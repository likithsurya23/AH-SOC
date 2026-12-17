const Decoy = require("../decoys/decoy.model");
const HoneypotSession = require("../sessions/honeypotSession.model");
const InteractionEvent = require("../sessions/interactionEvent.model");
const ResponderConfig = require("../ai/responderConfig.model");
const ThreatIndicator = require("../threats/threatIndicator.model");
const Notification = require("../notifications/notification.model");
const AuditLog = require("../audit-logs/auditLog.model");
const AppError = require("../../utils/appError");

const RANGE_CONFIG = {
  "1H": { ms: 60 * 60 * 1000, unit: "minute", binSize: 5 },
  "24H": { ms: 24 * 60 * 60 * 1000, unit: "hour", binSize: 1 },
  "7D": { ms: 7 * 24 * 60 * 60 * 1000, unit: "day", binSize: 1 },
  "30D": { ms: 30 * 24 * 60 * 60 * 1000, unit: "day", binSize: 1 },
};

const computePercentile = (sortedAsc, p) => {
  if (!sortedAsc.length) return 0;
  const idx = Math.min(
    sortedAsc.length - 1,
    Math.max(0, Math.ceil((p / 100) * sortedAsc.length) - 1)
  );
  return Math.round(sortedAsc[idx]);
};

const deriveNetworkStatus = (decoys) => {
  if (!decoys.length) return "unknown";
  const onlineCount = decoys.filter((d) => d.status === "online").length;
  const degradedCount = decoys.filter((d) => d.status === "degraded").length;
  const configuredCount = decoys.filter((d) => d.status !== "not_configured").length;

  if (configuredCount === 0) return "unknown";
  if (onlineCount === configuredCount && degradedCount === 0) return "operational";
  if (onlineCount > 0 || degradedCount > 0) return "degraded";
  return "offline";
};

const getOverview = async (userId) => {
  const [
    decoys,
    activeSessionsCount,
    totalInteractionsCount,
    indicatorStats,
    activeResponder,
    recentEvents,
    unreadNotificationsCount,
    recentSessions,
    recentIndicators,
    recentAudits,
  ] = await Promise.all([
    Decoy.find({}).sort({ serviceType: 1, decoyId: 1 }).lean(),
    HoneypotSession.countDocuments({ sourceKind: "operational", status: "ACTIVE" }),
    InteractionEvent.countDocuments({ sourceKind: "operational" }),
    ThreatIndicator.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          pending: { $sum: { $cond: [{ $eq: ["$reviewStatus", "pending"] }, 1, 0] } },
          critical: { $sum: { $cond: [{ $eq: ["$severity", "critical"] }, 1, 0] } },
          high: { $sum: { $cond: [{ $eq: ["$severity", "high"] }, 1, 0] } },
          medium: { $sum: { $cond: [{ $eq: ["$severity", "medium"] }, 1, 0] } },
          low: { $sum: { $cond: [{ $eq: ["$severity", "low"] }, 1, 0] } },
        },
      },
    ]),
    ResponderConfig.findOne({ isActive: true }).lean(),
    InteractionEvent.find({ sourceKind: "operational" })
      .sort({ timestamp: -1 })
      .limit(500)
      .select("latencyMs validation fallback timestamp")
      .lean(),
    Notification.countDocuments({ recipientId: userId, isRead: false }),
    HoneypotSession.find({ sourceKind: "operational" })
      .sort({ startedAt: -1 })
      .limit(5)
      .select("sessionId serviceType sourceIp status startedAt")
      .lean(),
    ThreatIndicator.find({})
      .sort({ lastSeenAt: -1 })
      .limit(5)
      .select("indicatorId value type reviewStatus severity sourceService lastSeenAt")
      .lean(),
    AuditLog.find({ category: "decoys" })
      .sort({ createdAt: -1 })
      .limit(5)
      .select("auditId category action description outcome createdAt")
      .lean(),
  ]);

  const onlineDecoys = decoys.filter((d) => d.status === "online").length;
  const configuredDecoys = decoys.filter((d) => d.status !== "not_configured").length;

  const ind = indicatorStats[0] || {
    total: 0,
    pending: 0,
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
  };

  // Compute AI responder operational metrics from real InteractionEvent records
  const latencies = recentEvents
    .map((e) => e.latencyMs)
    .filter((v) => typeof v === "number" && Number.isFinite(v))
    .sort((a, b) => a - b);

  const checkedEvents = recentEvents.filter((e) => e.validation?.checked);
  const passedValidation = checkedEvents.filter((e) => e.validation?.status === "passed");
  const fallbackEvents = recentEvents.filter((e) => e.fallback?.triggered);

  const aiPerformance = {
    mode: activeResponder?.mode || "unconfigured",
    configName: activeResponder?.name || null,
    version: activeResponder?.version || null,
    status: activeResponder ? "active" : "unconfigured",
    totalResponses: recentEvents.length,
    medianLatencyMs: recentEvents.length ? computePercentile(latencies, 50) : null,
    p95LatencyMs: recentEvents.length ? computePercentile(latencies, 95) : null,
    validationPassRate: checkedEvents.length
      ? Math.round((passedValidation.length / checkedEvents.length) * 1000) / 10
      : null,
    fallbackRate: recentEvents.length
      ? Math.round((fallbackEvents.length / recentEvents.length) * 1000) / 10
      : null,
  };

  // Merge recent activity chronologically
  const activity = [
    ...recentSessions.map((s) => ({
      id: `sess-${s.sessionId}`,
      type: "session",
      title: `${s.serviceType.toUpperCase()} session ${s.status.toLowerCase()}`,
      description: `Source ${s.sourceIp} (${s.sessionId})`,
      timestamp: s.startedAt,
      targetRoute: `/(protected)/session/${s.sessionId}`,
    })),
    ...recentIndicators.map((i) => ({
      id: `ioc-${i.indicatorId}`,
      type: "indicator",
      title: `Candidate ${i.type.toUpperCase()} indicator`,
      description: `${i.value} (${i.reviewStatus})`,
      timestamp: i.lastSeenAt,
      targetRoute: `/(protected)/threat/${i.indicatorId}`,
    })),
    ...recentAudits.map((a) => ({
      id: `aud-${a.auditId}`,
      type: "decoy",
      title: a.action,
      description: a.description,
      timestamp: a.createdAt,
      targetRoute: "/(protected)/decoys",
    })),
  ]
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, 10);

  const nowMs = Date.now();
  const decoysWithStaleness = decoys.map((d) => {
    const hbMs = d.lastHeartbeatAt ? new Date(d.lastHeartbeatAt).getTime() : null;
    const stale =
      d.status === "online" &&
      (hbMs === null || nowMs - hbMs > 90 * 1000);
    return {
      decoyId: d.decoyId,
      name: d.name,
      serviceType: d.serviceType,
      status: d.status,
      port: d.port,
      activeSessionsCount: d.activeSessionsCount,
      totalInteractionsCount: d.totalInteractionsCount,
      lastHeartbeatAt: d.lastHeartbeatAt,
      stale,
    };
  });

  const isStale = decoysWithStaleness.some((d) => d.stale);

  return {
    generatedAt: new Date().toISOString(),
    unreadNotificationsCount,
    networkHealth: {
      status: deriveNetworkStatus(decoys),
      onlineCount: onlineDecoys,
      configuredCount: configuredDecoys,
      totalDecoys: decoys.length,
      isStale,
      lastUpdatedAt: new Date().toISOString(),
    },
    overview: {
      activeSessions: activeSessionsCount,
      totalInteractions: totalInteractionsCount,
      candidateIndicators: ind.total,
      activeDecoys: onlineDecoys,
    },
    decoys: decoysWithStaleness,
    aiPerformance,
    threatIntelligence: {
      totalIndicators: ind.total,
      pendingReviews: ind.pending,
      severityDistribution: {
        critical: ind.critical,
        high: ind.high,
        medium: ind.medium,
        low: ind.low,
      },
    },
    recentActivity: activity,
  };
};

const getActivityChart = async ({ range = "24H", service = "all" } = {}) => {
  const cfg = RANGE_CONFIG[range];
  if (!cfg) {
    throw new AppError("range must be one of: 1H, 24H, 7D, 30D", 400);
  }
  if (!["all", "ssh", "http", "database"].includes(service)) {
    throw new AppError("service must be one of: all, ssh, http, database", 400);
  }

  const since = new Date(Date.now() - cfg.ms);
  const match = {
    sourceKind: "operational",
    timestamp: { $gte: since },
  };
  if (service !== "all") {
    match.serviceType = service;
  }

  const buckets = await InteractionEvent.aggregate([
    { $match: match },
    {
      $group: {
        _id: {
          $dateTrunc: {
            date: "$timestamp",
            unit: cfg.unit,
            binSize: cfg.binSize,
          },
        },
        count: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
  ]);

  const points = buckets.map((b) => ({
    timestamp: b._id,
    label: new Date(b._id).toISOString(),
    count: b.count,
  }));

  const total = points.reduce((acc, p) => acc + p.count, 0);
  const peak = points.reduce((max, p) => (p.count > max ? p.count : max), 0);
  const average = points.length ? Math.round((total / points.length) * 10) / 10 : 0;

  return {
    range,
    service,
    since: since.toISOString(),
    points,
    summary: {
      total,
      peak,
      average,
    },
  };
};

module.exports = {
  getOverview,
  getActivityChart,
};
