const crypto = require("crypto");
const env = require("../../config/env");
const AppError = require("../../utils/appError");
const logger = require("../../utils/logger");
const Decoy = require("../decoys/decoy.model");
const EvaluationRun = require("../evaluations/evaluationRun.model");
const notificationService = require("../notifications/notification.service");
const HoneypotSession = require("../sessions/honeypotSession.model");
const InteractionEvent = require("../sessions/interactionEvent.model");
const sessionPublisher = require("../sessions/session.publisher");
const { ingestExtractedIndicatorsFromEvent } = require("../threats/threat.service");
const HoneypotServer = require("./honeypotServer.model");
const ServerControlResult = require("./serverControlResult.model");

const VALID_SERVICE_TYPES = new Set(["ssh", "http", "database"]);
const VALID_RESPONDER_MODES = new Set(["rule_based", "llm_no_validation", "llm_with_validation"]);

const mapRuntimeDecoyStatus = (runtimeStatus) => {
  switch ((runtimeStatus || "").toLowerCase()) {
    case "running":
    case "online":
      return "online";
    case "stopped":
    case "created":
    case "offline":
      return "offline";
    case "error":
    case "degraded":
      return "degraded";
    default:
      return "not_configured";
  }
};

const normalizeSessionStatus = (rawStatus) => {
  const upper = (rawStatus || "").toUpperCase();
  if (upper === "ACTIVE" || upper === "COMPLETED" || upper === "INTERRUPTED") {
    return upper;
  }
  if (upper === "CLOSED") return "COMPLETED";
  return "ACTIVE";
};

const defaultProtocolForService = (serviceType) => {
  if (serviceType === "http") return "http";
  if (serviceType === "database") return "mysql";
  return "tcp";
};

const computeServerWithStaleness = (doc) => {
  const obj = typeof doc.toObject === "function" ? doc.toObject() : { ...doc };
  const lastHb = obj.lastHeartbeatAt ? new Date(obj.lastHeartbeatAt).getTime() : null;
  const ageSeconds = lastHb !== null ? Math.max(0, Math.floor((Date.now() - lastHb) / 1000)) : null;
  const stale = ageSeconds === null ? true : ageSeconds > env.serverHeartbeatStaleSeconds;
  return {
    ...obj,
    effectiveStatus: stale ? "offline" : obj.status,
    heartbeatAgeSeconds: ageSeconds,
    stale,
  };
};

const registerServer = async (payload = {}) => {
  const serverId = (payload.server_id || "").trim();
  if (!serverId) {
    throw new AppError("server_id is required", 400);
  }

  const now = new Date();
  const existing = await HoneypotServer.findOne({ serverId });
  const registrationId = existing?.registrationId || `soc-reg-${serverId}`;

  const doc = await HoneypotServer.findOneAndUpdate(
    { serverId },
    {
      $set: {
        registrationId,
        appName: payload.app_name || "AH-Server Engine",
        appVersion: payload.app_version || "0.3.0",
        environment: payload.environment || "development",
        hostname: payload.hostname || "",
        platform: payload.platform || "",
        capabilities: Array.isArray(payload.capabilities) ? payload.capabilities : [],
        status: "online",
        lastRegisteredAt: now,
        lastHeartbeatAt: now,
      },
    },
    { upsert: true, new: true, runValidators: true }
  );

  logger.info("SocServers", `Registered AH-Server "${serverId}"`, { registrationId });

  return {
    registration_id: doc.registrationId,
    server_id: doc.serverId,
    status: "registered",
  };
};

const recordServerHeartbeat = async (serverId, payload = {}) => {
  const now = new Date();
  const serverDoc = await HoneypotServer.findOneAndUpdate(
    { serverId },
    {
      $set: {
        status: payload.status === "degraded" ? "degraded" : "online",
        cpuPercent: Number(payload.cpu_percent ?? 0),
        memoryPercent: Number(payload.memory_percent ?? 0),
        diskPercent: Number(payload.disk_percent ?? 0),
        uptimeSeconds: Number(payload.uptime_seconds ?? 0),
        pendingSyncItems: Number(payload.pending_sync_items ?? 0),
        lastHeartbeatAt: now,
      },
      $setOnInsert: {
        registrationId: `soc-reg-${serverId}`,
        lastRegisteredAt: now,
      },
    },
    { upsert: true, new: true, runValidators: true }
  );

  if (Array.isArray(payload.decoys)) {
    for (const d of payload.decoys) {
      if (!d || !d.decoy_id) continue;
      const mappedStatus = mapRuntimeDecoyStatus(d.status);
      const existing = await Decoy.findOne({ decoyId: d.decoy_id });
      if (existing) {
        const previousStatus = existing.status;
        const updates = {
          status: mappedStatus,
          lastHeartbeatAt: now,
        };
        if (Number.isInteger(d.host_port) && d.host_port > 0) {
          updates.port = d.host_port;
        }
        const updated = await Decoy.findOneAndUpdate(
          { decoyId: d.decoy_id },
          { $set: updates },
          { new: true }
        );
        sessionPublisher.publishDecoyHeartbeat(updated);
        if (previousStatus !== mappedStatus) {
          sessionPublisher.publishDecoyUpdated(updated);
          await notificationService
            .notifyDecoyStatusTransition({
              decoy: updated,
              previousStatus,
              nextStatus: mappedStatus,
            })
            .catch(() => {});
        }
      } else if (VALID_SERVICE_TYPES.has(d.service_type)) {
        const port = Number.isInteger(d.host_port) && d.host_port > 0
          ? d.host_port
          : d.service_type === "http"
            ? 8080
            : d.service_type === "database"
              ? 3306
              : 2222;
        const created = await Decoy.create({
          decoyId: d.decoy_id,
          name: d.decoy_id,
          serviceType: d.service_type,
          status: mappedStatus,
          port,
          host: "127.0.0.1",
          protocol: defaultProtocolForService(d.service_type),
          environment: "lab",
          lastHeartbeatAt: now,
        });
        sessionPublisher.publishDecoyUpdated(created);
      }
    }
  }

  sessionPublisher.publishServerHeartbeat(serverDoc);
  return { ok: true, server_id: serverId };
};

const ensureDecoyForSync = async (decoyId, serviceType = "ssh") => {
  const existing = await Decoy.findOne({ decoyId });
  if (existing) return existing;
  const safeService = VALID_SERVICE_TYPES.has(serviceType) ? serviceType : "ssh";
  return Decoy.create({
    decoyId,
    name: decoyId,
    serviceType: safeService,
    status: "online",
    port: safeService === "http" ? 8080 : safeService === "database" ? 3306 : 2222,
    host: "127.0.0.1",
    protocol: defaultProtocolForService(safeService),
    environment: "lab",
  });
};

const syncSessionItem = async (item) => {
  const p = item.payload || {};
  const sessionId = p.session_id || item.entity_id;
  if (!sessionId) {
    throw new Error("Missing session_id in session sync payload");
  }

  if (item.operation === "close") {
    const existing = await HoneypotSession.findOne({ sessionId });
    if (!existing) {
      throw new Error(`Session "${sessionId}" not found for close`);
    }
    const nextStatus = normalizeSessionStatus(p.status || "COMPLETED");
    const endedAt = p.ended_at ? new Date(p.ended_at) : new Date();
    const durationMs = Math.max(0, endedAt.getTime() - existing.startedAt.getTime());
    const closed = await HoneypotSession.findOneAndUpdate(
      { _id: existing._id },
      {
        $set: {
          status: nextStatus === "ACTIVE" ? "COMPLETED" : nextStatus,
          endedAt,
          lastActivityAt: endedAt,
          durationMs,
        },
      },
      { new: true }
    );
    sessionPublisher.publishSessionClosed(closed);
    return "acked";
  }

  const existing = await HoneypotSession.findOne({ sessionId });
  if (existing) {
    return "acked";
  }

  const decoy = await ensureDecoyForSync(p.decoy_id || "decoy-ssh-01", p.service_type);
  const startedAt = p.started_at ? new Date(p.started_at) : new Date();
  const doc = await HoneypotSession.create({
    sessionId,
    decoyId: decoy._id,
    serviceType: VALID_SERVICE_TYPES.has(p.service_type) ? p.service_type : decoy.serviceType,
    sourceIp: p.source_ip || "127.0.0.1",
    sourceKind: p.source_kind === "evaluation" ? "evaluation" : "operational",
    status: normalizeSessionStatus(p.status || "ACTIVE"),
    startedAt,
    lastActivityAt: startedAt,
    interactionCount: 0,
  });
  sessionPublisher.publishSessionCreated(doc);
  return "acked";
};

const syncEventItem = async (item) => {
  const p = item.payload || {};
  const eventId = p.event_id || item.entity_id;
  if (!eventId) {
    throw new Error("Missing event_id in event sync payload");
  }

  const dupByEventId = await InteractionEvent.findOne({ eventId }).select("_id").lean();
  if (dupByEventId) {
    return "duplicate";
  }

  const session = await HoneypotSession.findOne({ sessionId: p.session_id });
  if (!session) {
    throw new Error(`Session "${p.session_id}" not yet synced`);
  }

  const seq = Number.isInteger(p.sequence_number) ? p.sequence_number : 1;
  const dupBySeq = await InteractionEvent.findOne({
    sessionId: session._id,
    sequenceNumber: seq,
  })
    .select("_id")
    .lean();
  if (dupBySeq) {
    return "duplicate";
  }

  const serviceType = VALID_SERVICE_TYPES.has(p.service_type || p.event_type)
    ? p.service_type || p.event_type
    : session.serviceType;
  const responderMode = VALID_RESPONDER_MODES.has(p.responder_mode)
    ? p.responder_mode
    : "rule_based";
  const eventTs = p.timestamp ? new Date(p.timestamp) : new Date();

  const eventPayload = {
    eventId,
    sessionId: session._id,
    sessionKey: session.sessionId,
    decoyId: session.decoyId,
    serviceType,
    sourceKind: p.source_kind === "evaluation" ? "evaluation" : session.sourceKind,
    sequenceNumber: seq,
    timestamp: eventTs,
    sourceIp: p.source_ip || session.sourceIp,
    responderMode,
    modelName: p.model_name || null,
    modelRevision: p.model_revision || null,
    generatedResponse: p.generated_response || p.final_response || "",
    finalResponse: p.final_response || "",
    latencyMs: Number(p.latency_ms ?? 0),
    validation: {
      checked: Boolean(p.validation_checked),
      valid: p.validation_valid ?? null,
      status: p.validation_status || "not_applicable",
      failureReason: p.validation_failure_reason || null,
      contradictionDetected: Boolean(p.contradiction_detected),
    },
    fallback: {
      triggered: Boolean(p.fallback_triggered),
      reason: p.fallback_reason || null,
      fallbackMode: p.fallback_mode || null,
    },
  };

  if (serviceType === "ssh") {
    eventPayload.ssh = {
      command: p.command || "",
      workingDirectory: p.working_directory || "/root",
      exitCode: Number.isInteger(p.exit_code) ? p.exit_code : 0,
      terminalOutput: p.final_response || "",
    };
  } else if (serviceType === "http") {
    eventPayload.http = {
      method: p.http_method || "GET",
      path: p.http_path || "/",
      statusCode: Number.isInteger(p.http_status_code) ? p.http_status_code : 200,
      responseBodySnippet: p.final_response || "",
    };
  } else if (serviceType === "database") {
    eventPayload.database = {
      engine: "mysql",
      query: p.command || "",
      simulatedResult: p.final_response || "",
    };
  }

  let created;
  try {
    created = await InteractionEvent.create(eventPayload);
  } catch (err) {
    if (err.code === 11000) {
      return "duplicate";
    }
    throw err;
  }

  const updatedSession = await HoneypotSession.findByIdAndUpdate(
    session._id,
    {
      $inc: { interactionCount: 1 },
      $set: {
        lastActivityAt: eventTs,
        responderModeUsed: responderMode,
      },
    },
    { new: true }
  );

  if (created.sourceKind === "operational") {
    await ingestExtractedIndicatorsFromEvent(created).catch((iocErr) => {
      logger.warn("SocSync", "IOC extraction failed on synced event", {
        eventId: created.eventId,
        error: iocErr.message,
      });
    });
    await notificationService.notifyAIFallbackThreshold(created).catch(() => {});
  }

  sessionPublisher.publishEventIngested(created, updatedSession || session);
  return "acked";
};

const syncEvaluationItem = async (item) => {
  const p = item.payload || {};
  const runId = p.run_id || item.entity_id;
  if (!runId) {
    throw new Error("Missing run_id in evaluation sync payload");
  }

  const existing = await EvaluationRun.findOne({ runId });
  if (item.entity_type === "evaluation_realism_review" && existing) {
    if (Array.isArray(existing.results) && existing.results.length > 0) {
      existing.results[0].metrics.replyRealismScore = p.reply_realism_score ?? null;
    }
    existing.notes = p.realism_notes || existing.notes;
    await existing.save();
    sessionPublisher.publishEvaluationUpdated(existing);
    return "acked";
  }

  const updated = await EvaluationRun.findOneAndUpdate(
    { runId },
    {
      $setOnInsert: {
        runId,
        name: p.name || `Evaluation ${runId}`,
        datasetName: p.scenario_name || "ssh_eval_v1",
      },
      $set: {
        status: p.status || "completed",
        totalTestCases: Number(p.total_commands ?? 0),
        notes: p.notes || "",
      },
    },
    { upsert: true, new: true }
  );
  sessionPublisher.publishEvaluationUpdated(updated);
  return "acked";
};

const processSyncBatch = async (serverId, items = []) => {
  const ackedIds = [];
  const duplicateIds = [];
  const failedItems = [];

  for (const item of items) {
    const outboxId = item.outbox_id;
    try {
      let outcome = "acked";
      if (item.entity_type === "session") {
        outcome = await syncSessionItem(item);
      } else if (item.entity_type === "event") {
        outcome = await syncEventItem(item);
      } else if (
        item.entity_type === "evaluation_run" ||
        item.entity_type === "evaluation_realism_review"
      ) {
        outcome = await syncEvaluationItem(item);
      }

      if (outcome === "duplicate") {
        duplicateIds.push(outboxId);
      } else {
        ackedIds.push(outboxId);
      }
    } catch (err) {
      failedItems.push({
        outbox_id: outboxId,
        error: err.message || "Failed to sync item",
      });
    }
  }

  await HoneypotServer.findOneAndUpdate(
    { serverId },
    { $set: { lastSyncAt: new Date() } }
  );

  return {
    acked_ids: ackedIds,
    duplicate_ids: duplicateIds,
    failed_items: failedItems,
  };
};

const recordControlResult = async (serverId, requestId, payload = {}) => {
  const doc = await ServerControlResult.findOneAndUpdate(
    { requestId },
    {
      $set: {
        serverId,
        status: payload.status || "completed",
        result: payload.result || {},
        executedAt: payload.executed_at ? new Date(payload.executed_at) : new Date(),
      },
    },
    { upsert: true, new: true }
  );

  const decoyRes = payload.result || {};
  if (decoyRes.decoy_id && decoyRes.status) {
    const updated = await Decoy.findOneAndUpdate(
      { decoyId: decoyRes.decoy_id },
      { $set: { status: mapRuntimeDecoyStatus(decoyRes.status) } },
      { new: true }
    );
    if (updated) {
      sessionPublisher.publishDecoyUpdated(updated);
    }
  }

  return { ok: true, request_id: doc.requestId };
};

const listServers = async () => {
  const docs = await HoneypotServer.find({}).sort({ updatedAt: -1 });
  return docs.map(computeServerWithStaleness);
};

const getServer = async (serverId) => {
  const doc = await HoneypotServer.findOne({ serverId });
  if (!doc) {
    throw new AppError(`Honeypot server "${serverId}" not found`, 404);
  }
  return computeServerWithStaleness(doc);
};

module.exports = {
  registerServer,
  recordServerHeartbeat,
  processSyncBatch,
  recordControlResult,
  listServers,
  getServer,
  mapRuntimeDecoyStatus,
};
