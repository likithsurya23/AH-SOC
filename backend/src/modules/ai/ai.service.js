const crypto = require("crypto");
const ResponderConfig = require("./responderConfig.model");
const InteractionEvent = require("../sessions/interactionEvent.model");
const AuditLog = require("../audit-logs/auditLog.model");
const sessionPublisher = require("../sessions/session.publisher");
const AppError = require("../../utils/appError");

const RANGE_MS = {
  "1H": { ms: 60 * 60 * 1000, unit: "minute", binSize: 5 },
  "24H": { ms: 24 * 60 * 60 * 1000, unit: "hour", binSize: 1 },
  "7D": { ms: 7 * 24 * 60 * 60 * 1000, unit: "day", binSize: 1 },
};

const VALID_MODES = ["rule_based", "llm_no_validation", "llm_with_validation"];
const VALID_SCOPES = ["all", "ssh", "http", "database"];

const percentile = (sortedAsc, p) => {
  if (!sortedAsc.length) return 0;
  const idx = Math.min(
    sortedAsc.length - 1,
    Math.max(0, Math.ceil((p / 100) * sortedAsc.length) - 1)
  );
  return Math.round(sortedAsc[idx]);
};

const getResponderConfig = async () => {
  const [activeConfig, history] = await Promise.all([
    ResponderConfig.findOne({ isActive: true }).lean(),
    ResponderConfig.find({})
      .sort({ version: -1, createdAt: -1 })
      .limit(10)
      .lean(),
  ]);
  return { activeConfig, history };
};

const updateResponderConfig = async (body = {}, actor, meta = {}) => {
  const {
    configKey = "default-responder",
    name,
    mode,
    serviceScope = "all",
    modelName = null,
    temperature = 0.2,
    maxTokens = 512,
    timeoutMs = 5000,
    fallbackToRuleBased = true,
    systemPromptVersion = null,
    notes = "",
  } = body;

  if (!VALID_MODES.includes(mode)) {
    throw new AppError(`mode must be one of: ${VALID_MODES.join(", ")}`, 400);
  }
  if (!VALID_SCOPES.includes(serviceScope)) {
    throw new AppError(`serviceScope must be one of: ${VALID_SCOPES.join(", ")}`, 400);
  }

  const latest = await ResponderConfig.findOne({ configKey }).sort({ version: -1 }).lean();
  const nextVersion = latest ? latest.version + 1 : 1;

  // Deactivate current active config before creating the new active version
  await ResponderConfig.updateMany({ isActive: true }, { $set: { isActive: false } });

  const created = await ResponderConfig.create({
    configKey,
    version: nextVersion,
    isActive: true,
    name: name || `Responder v${nextVersion} (${mode})`,
    mode,
    serviceScope,
    modelName,
    temperature,
    maxTokens,
    timeoutMs,
    validationEnabled: mode === "llm_with_validation",
    fallbackToRuleBased: Boolean(fallbackToRuleBased),
    systemPromptVersion,
    notes,
    createdBy: actor._id,
  });

  await AuditLog.create({
    auditId: `aud-ai-${crypto.randomUUID()}`,
    category: "configuration",
    action: "RESPONDER_CONFIG_UPDATED",
    description: `Activated responder config "${created.name}" (${mode}, v${nextVersion})`,
    outcome: "success",
    actorId: actor._id,
    actorEmail: actor.email,
    targetType: "responderConfig",
    targetId: `${configKey}@v${nextVersion}`,
    changes: { mode, serviceScope, validationEnabled: created.validationEnabled, version: nextVersion },
    ip: meta.ip || null,
    userAgent: meta.userAgent || null,
  });

  sessionPublisher.publishResponderUpdated(created);
  return created;
};

const getPerformanceMetrics = async (range = "24H") => {
  const cfg = RANGE_MS[range];
  if (!cfg) {
    throw new AppError("range must be one of: 1H, 24H, 7D", 400);
  }

  const since = new Date(Date.now() - cfg.ms);
  const [activeConfig, events, trendBuckets] = await Promise.all([
    ResponderConfig.findOne({ isActive: true }).lean(),
    InteractionEvent.find({ sourceKind: "operational", timestamp: { $gte: since } })
      .select("latencyMs validation fallback responderMode timestamp")
      .lean(),
    InteractionEvent.aggregate([
      { $match: { sourceKind: "operational", timestamp: { $gte: since } } },
      {
        $group: {
          _id: {
            $dateTrunc: {
              date: "$timestamp",
              unit: cfg.unit,
              binSize: cfg.binSize,
            },
          },
          avgLatencyMs: { $avg: "$latencyMs" },
          maxLatencyMs: { $max: "$latencyMs" },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
  ]);

  const latencies = events
    .map((e) => e.latencyMs)
    .filter((v) => typeof v === "number" && Number.isFinite(v))
    .sort((a, b) => a - b);

  const totalResponses = events.length;
  const timeoutCount = events.filter(
    (e) =>
      e.fallback?.reason === "timeout" ||
      (activeConfig?.timeoutMs && e.latencyMs >= activeConfig.timeoutMs)
  ).length;
  const fallbackCount = events.filter((e) => e.fallback?.triggered).length;
  const checkedEvents = events.filter((e) => e.validation?.checked);
  const passedCount = checkedEvents.filter((e) => e.validation?.status === "passed").length;
  const failedCount = checkedEvents.filter((e) => e.validation?.status === "failed").length;

  const validationApplicable = activeConfig
    ? activeConfig.mode === "llm_with_validation"
    : checkedEvents.length > 0;

  return {
    range,
    since: since.toISOString(),
    engineStatus: activeConfig ? "active" : "unconfigured",
    activeMode: activeConfig?.mode || "unconfigured",
    totalResponses,
    medianLatencyMs: percentile(latencies, 50),
    p95LatencyMs: percentile(latencies, 95),
    timeoutRate: totalResponses
      ? Math.round((timeoutCount / totalResponses) * 1000) / 10
      : 0,
    fallbackRate: totalResponses
      ? Math.round((fallbackCount / totalResponses) * 1000) / 10
      : 0,
    validation: {
      applicable: validationApplicable,
      checkedCount: checkedEvents.length,
      passedCount,
      failedCount,
      passRate:
        validationApplicable && checkedEvents.length
          ? Math.round((passedCount / checkedEvents.length) * 1000) / 10
          : null,
    },
    latencyTrend: trendBuckets.map((b) => ({
      timestamp: b._id,
      avgLatencyMs: Math.round(b.avgLatencyMs || 0),
      maxLatencyMs: Math.round(b.maxLatencyMs || 0),
      count: b.count,
    })),
  };
};

const getResponderStatus = async () => {
  const [activeConfig, totalOperationalEvents, latestEvent] = await Promise.all([
    ResponderConfig.findOne({ isActive: true }).lean(),
    InteractionEvent.countDocuments({ sourceKind: "operational" }),
    InteractionEvent.findOne({ sourceKind: "operational" })
      .sort({ timestamp: -1 })
      .select("timestamp responderMode modelName modelRevision latencyMs validation fallback")
      .lean(),
  ]);

  return {
    engineStatus: activeConfig ? "active" : "unconfigured",
    activeConfig,
    totalOperationalEvents,
    lastEventAt: latestEvent?.timestamp || null,
    lastEventSummary: latestEvent || null,
  };
};

const getResponseHistory = async (query = {}) => {
  const page = query.page === undefined ? 1 : Number(query.page);
  const limit = query.limit === undefined ? 25 : Number(query.limit);
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new AppError("Invalid pagination parameters", 400);
  }

  const filter = { sourceKind: "operational" };
  if (query.mode && VALID_MODES.includes(query.mode)) {
    filter.responderMode = query.mode;
  }
  if (query.validationStatus && ["passed", "failed", "not_applicable"].includes(query.validationStatus)) {
    filter["validation.status"] = query.validationStatus;
  }
  if (query.fallbackOnly === "true") {
    filter["fallback.triggered"] = true;
  }

  const [responses, total] = await Promise.all([
    InteractionEvent.find(filter)
      .sort({ timestamp: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select(
        "eventId sessionKey serviceType timestamp responderMode modelName modelRevision ssh.command generatedResponse expectedOutcome finalResponse latencyMs validation fallback"
      )
      .lean(),
    InteractionEvent.countDocuments(filter),
  ]);

  return {
    responses,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
};

module.exports = {
  getResponderStatus,
  getResponderConfig,
  updateResponderConfig,
  getPerformanceMetrics,
  getResponseHistory,
};
