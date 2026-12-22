const crypto = require("crypto");
const env = require("../../config/env");
const AppError = require("../../utils/appError");
const logger = require("../../utils/logger");
const AuditLog = require("../audit-logs/auditLog.model");
const decoyRepository = require("./decoy.repository");
const decoyRuntime = require("./decoy.runtime");
const notificationService = require("../notifications/notification.service");
const sessionPublisher = require("../sessions/session.publisher");
const { validateUpdateDecoyConfigInput, validateLifecycleTransition } = require("./decoy.validation");

const HEARTBEAT_STALE_THRESHOLD_SECONDS = 90;

const recordDecoyAudit = async ({
  action,
  description,
  outcome,
  actor = null,
  decoyId,
  changes = null,
  meta = {},
}) => {
  try {
    await AuditLog.create({
      auditId: `aud-decoy-${crypto.randomUUID()}`,
      category: "decoys",
      action,
      description,
      outcome,
      actorId: actor?._id || null,
      actorEmail: actor?.email || null,
      targetType: "decoy",
      targetId: decoyId,
      changes,
      ip: meta.ip || null,
      userAgent: meta.userAgent || null,
    });
  } catch (err) {
    logger.warn("DecoyAudit", "Failed to persist decoy audit log", {
      action,
      decoyId,
      error: err.message,
    });
  }
};

const buildSummary = (decoys) => {
  const summary = {
    total: decoys.length,
    online: 0,
    offline: 0,
    degraded: 0,
    not_configured: 0,
  };
  for (const d of decoys) {
    if (summary[d.status] !== undefined) {
      summary[d.status] += 1;
    }
  }
  return summary;
};

const listDecoys = async (filter = {}) => {
  const decoys = await decoyRepository.findAll(filter);
  return {
    decoys,
    summary: buildSummary(decoys),
  };
};

const getDecoy = async (decoyId) => {
  const decoy = await decoyRepository.findByDecoyId(decoyId);
  if (!decoy) {
    throw new AppError(`Decoy "${decoyId}" not found`, 404);
  }
  return decoy;
};

const registerDecoy = async (input, actor, meta = {}) => {
  const existing = await decoyRepository.findByDecoyId(input.decoyId);
  if (existing) {
    throw new AppError(`Decoy "${input.decoyId}" is already registered`, 409);
  }

  const portConflict = await decoyRepository.findByHostAndPort(input.host, input.port);
  if (portConflict) {
    throw new AppError(
      `Port ${input.port} on ${input.host} is already assigned to decoy "${portConflict.decoyId}"`,
      409
    );
  }

  const decoy = await decoyRepository.createDecoy({
    ...input,
    updatedBy: actor._id,
  });

  if (env.honeypotRuntimeUrl) {
    try {
      await decoyRuntime.executeLifecycleAction({
        decoy,
        action: "create",
        params: {
          decoy_id: decoy.decoyId,
          name: decoy.name,
          service_type: decoy.serviceType,
          host_port: decoy.port,
          bind_host: decoy.host === "0.0.0.0" ? "127.0.0.1" : decoy.host,
          ...(decoy.containerName ? { container_name: decoy.containerName } : {}),
        },
        actorEmail: actor?.email || null,
      });
    } catch (err) {
      await decoyRepository.deleteByDecoyId(decoy.decoyId).catch(() => {});
      throw err;
    }
  }

  await recordDecoyAudit({
    action: "DECOY_REGISTERED",
    description: `Registered ${decoy.serviceType.toUpperCase()} decoy "${decoy.decoyId}" on port ${decoy.port}`,
    outcome: "success",
    actor,
    decoyId: decoy.decoyId,
    changes: {
      serviceType: decoy.serviceType,
      port: decoy.port,
      host: decoy.host,
      environment: decoy.environment,
    },
    meta,
  });

  sessionPublisher.publishDecoyUpdated(decoy);
  return decoy;
};

const updateDecoyConfig = async (decoyId, rawBody, actor, meta = {}) => {
  const existing = await getDecoy(decoyId);
  const updates = validateUpdateDecoyConfigInput(rawBody, existing.serviceType);

  const nextHost = updates.host ?? existing.host;
  const nextPort = updates.port ?? existing.port;
  if (updates.host !== undefined || updates.port !== undefined) {
    const portConflict = await decoyRepository.findByHostAndPort(nextHost, nextPort, decoyId);
    if (portConflict) {
      throw new AppError(
        `Port ${nextPort} on ${nextHost} is already assigned to decoy "${portConflict.decoyId}"`,
        409
      );
    }
  }

  if (updates.serviceConfig) {
    updates.serviceConfig = {
      ...(existing.serviceConfig || {}),
      ...updates.serviceConfig,
    };
  }

  const updated = await decoyRepository.updateConfigByDecoyId(decoyId, {
    ...updates,
    updatedBy: actor._id,
  });

  await recordDecoyAudit({
    action: "DECOY_CONFIG_UPDATED",
    description: `Updated configuration for decoy "${decoyId}"`,
    outcome: "success",
    actor,
    decoyId,
    changes: updates,
    meta,
  });

  sessionPublisher.publishDecoyUpdated(updated);
  return updated;
};

const checkDecoyHealth = async (decoyId) => {
  const decoy = await getDecoy(decoyId);
  const now = Date.now();
  const heartbeatAgeSeconds = decoy.lastHeartbeatAt
    ? Math.max(0, Math.floor((now - decoy.lastHeartbeatAt.getTime()) / 1000))
    : null;
  const stale =
    heartbeatAgeSeconds === null
      ? decoy.status === "online"
      : heartbeatAgeSeconds > HEARTBEAT_STALE_THRESHOLD_SECONDS;

  return {
    decoyId: decoy.decoyId,
    name: decoy.name,
    serviceType: decoy.serviceType,
    status: decoy.status,
    port: decoy.port,
    host: decoy.host,
    uptimeSeconds: decoy.uptimeSeconds,
    activeSessionsCount: decoy.activeSessionsCount,
    totalInteractionsCount: decoy.totalInteractionsCount,
    lastHeartbeatAt: decoy.lastHeartbeatAt,
    heartbeatAgeSeconds,
    stale,
    runtime: await decoyRuntime.getRuntimeStatus(),
  };
};

const recordHeartbeat = async (decoyId, input) => {
  const existing = await getDecoy(decoyId);
  const updates = {
    status: input.status,
    lastHeartbeatAt: new Date(),
  };

  if (input.uptimeSeconds !== undefined) {
    updates.uptimeSeconds = input.uptimeSeconds;
  } else if (input.status === "offline") {
    updates.uptimeSeconds = 0;
  }

  if (input.activeSessionsCount !== undefined) {
    updates.activeSessionsCount = input.activeSessionsCount;
  } else if (input.status === "offline") {
    updates.activeSessionsCount = 0;
  }

  if (input.totalInteractionsCount !== undefined) {
    updates.totalInteractionsCount = input.totalInteractionsCount;
  }

  logger.info("DecoyHeartbeat", `Heartbeat recorded for ${existing.decoyId}`, {
    status: updates.status,
    uptimeSeconds: updates.uptimeSeconds ?? existing.uptimeSeconds,
  });

  const updated = await decoyRepository.recordHeartbeatByDecoyId(decoyId, updates);
  sessionPublisher.publishDecoyHeartbeat(updated);
  await notificationService
    .notifyDecoyStatusTransition({
      decoy: updated || existing,
      previousStatus: existing.status,
      nextStatus: updates.status,
    })
    .catch(() => {});
  return updated;
};

const requestLifecycleAction = async (decoyId, action, actor, meta = {}) => {
  const decoy = await getDecoy(decoyId);
  validateLifecycleTransition(decoy.status, action);

  try {
    const runtimeResult = await decoyRuntime.executeLifecycleAction({
      decoy,
      action,
      actorEmail: actor?.email || null,
    });
    const nextStatus = action === "stop" ? "offline" : "online";
    const updated = await decoyRepository.updateConfigByDecoyId(decoyId, {
      status: nextStatus,
      lastHeartbeatAt: new Date(),
      ...(action === "stop" ? { uptimeSeconds: 0, activeSessionsCount: 0 } : {}),
    });
    sessionPublisher.publishDecoyUpdated(updated || decoy);
    await recordDecoyAudit({
      action: `DECOY_${action.toUpperCase()}_REQUESTED`,
      description: `Executed ${action} on decoy "${decoyId}"`,
      outcome: "success",
      actor,
      decoyId,
      meta,
    });
    return {
      message: `Decoy "${decoyId}" ${action} completed`,
      decoy: updated || decoy,
      runtime: runtimeResult,
    };
  } catch (err) {
    await recordDecoyAudit({
      action: `DECOY_${action.toUpperCase()}_REQUESTED`,
      description: `Requested ${action} on decoy "${decoyId}" (${err.message})`,
      outcome: "failure",
      actor,
      decoyId,
      meta,
    });
    throw err;
  }
};

const deleteDecoy = async (decoyId, actor, meta = {}) => {
  const decoy = await getDecoy(decoyId);

  if (env.honeypotRuntimeUrl) {
    await decoyRuntime.executeLifecycleAction({
      decoy,
      action: "delete",
      actorEmail: actor?.email || null,
    });
  }

  await decoyRepository.deleteByDecoyId(decoyId);
  await recordDecoyAudit({
    action: "DECOY_DELETED",
    description: `Deleted decoy "${decoyId}"`,
    outcome: "success",
    actor,
    decoyId,
    meta,
  });
  sessionPublisher.publishDecoyUpdated({
    ...(typeof decoy.toObject === "function" ? decoy.toObject() : decoy),
    status: "offline",
  });
  return { decoyId, deleted: true };
};

module.exports = {
  listDecoys,
  getDecoy,
  registerDecoy,
  updateDecoyConfig,
  checkDecoyHealth,
  recordHeartbeat,
  requestLifecycleAction,
  deleteDecoy,
};
