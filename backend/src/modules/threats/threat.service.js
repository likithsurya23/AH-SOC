const crypto = require("crypto");
const ThreatIndicator = require("./threatIndicator.model");
const AuditLog = require("../audit-logs/auditLog.model");
const notificationService = require("../notifications/notification.service");
const sessionPublisher = require("../sessions/session.publisher");
const { extractCandidateIndicators } = require("./ioc.extractor");
const AppError = require("../../utils/appError");

const VALID_REVIEW_STATUSES = ["pending", "approved", "rejected"];
const VALID_TYPES = ["ip", "domain", "url", "hash"];

const listIndicators = async (query = {}) => {
  const page = query.page === undefined ? 1 : Number(query.page);
  const limit = query.limit === undefined ? 20 : Number(query.limit);
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new AppError("Invalid pagination parameters", 400);
  }

  const filter = {};
  if (query.reviewStatus && query.reviewStatus !== "all") {
    if (!VALID_REVIEW_STATUSES.includes(query.reviewStatus)) {
      throw new AppError("Invalid reviewStatus filter", 400);
    }
    filter.reviewStatus = query.reviewStatus;
  }
  if (query.type && query.type !== "all") {
    if (!VALID_TYPES.includes(query.type)) {
      throw new AppError("Invalid indicator type filter", 400);
    }
    filter.type = query.type;
  }
  if (query.q && typeof query.q === "string" && query.q.trim()) {
    const escaped = query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "i");
    filter.$or = [{ indicatorId: regex }, { value: regex }];
  }

  const [indicators, total, summaryAgg] = await Promise.all([
    ThreatIndicator.find(filter)
      .sort({ lastSeenAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    ThreatIndicator.countDocuments(filter),
    ThreatIndicator.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          pending: { $sum: { $cond: [{ $eq: ["$reviewStatus", "pending"] }, 1, 0] } },
          approved: { $sum: { $cond: [{ $eq: ["$reviewStatus", "approved"] }, 1, 0] } },
          rejected: { $sum: { $cond: [{ $eq: ["$reviewStatus", "rejected"] }, 1, 0] } },
        },
      },
    ]),
  ]);

  const summary = summaryAgg[0] || { total: 0, pending: 0, approved: 0, rejected: 0 };
  delete summary._id;

  return {
    indicators,
    summary,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
};

const getThreatSummary = async () => {
  const [statusAgg, typeAgg] = await Promise.all([
    ThreatIndicator.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          pending: { $sum: { $cond: [{ $eq: ["$reviewStatus", "pending"] }, 1, 0] } },
          approved: { $sum: { $cond: [{ $eq: ["$reviewStatus", "approved"] }, 1, 0] } },
          rejected: { $sum: { $cond: [{ $eq: ["$reviewStatus", "rejected"] }, 1, 0] } },
        },
      },
    ]),
    ThreatIndicator.aggregate([
      {
        $group: {
          _id: "$type",
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const counts = statusAgg[0] || { total: 0, pending: 0, approved: 0, rejected: 0 };
  delete counts._id;

  const byType = { ip: 0, domain: 0, url: 0, hash: 0 };
  for (const row of typeAgg) {
    if (row._id && byType[row._id] !== undefined) {
      byType[row._id] = row.count;
    }
  }

  return { ...counts, byType };
};

const getIndicatorEvidence = async (indicatorId) => {
  const indicator = await ThreatIndicator.findOne({ indicatorId })
    .select("indicatorId value type reviewStatus evidenceRefs")
    .populate("evidenceRefs.sessionId", "sessionId serviceType sourceIp status startedAt")
    .populate("evidenceRefs.eventId", "eventId sequenceNumber timestamp serviceType ssh http database")
    .populate("evidenceRefs.decoyId", "decoyId name serviceType port")
    .lean();

  if (!indicator) {
    throw new AppError(`Indicator "${indicatorId}" not found`, 404);
  }
  return {
    indicatorId: indicator.indicatorId,
    value: indicator.value,
    type: indicator.type,
    reviewStatus: indicator.reviewStatus,
    evidenceRefs: indicator.evidenceRefs || [],
  };
};

const buildExcerpt = (event) => {
  if (event.ssh?.command) return String(event.ssh.command).slice(0, 500);
  if (event.http?.method || event.http?.path) {
    return `${event.http.method || "GET"} ${event.http.path || "/"}`.slice(0, 500);
  }
  if (event.database?.query) return String(event.database.query).slice(0, 500);
  return `Source ${event.sourceIp}`.slice(0, 500);
};

const ingestExtractedIndicatorsFromEvent = async (event) => {
  if (!event || event.sourceKind !== "operational") {
    return [];
  }

  const candidates = extractCandidateIndicators(event);
  if (!candidates.length) {
    return [];
  }

  const excerpt = buildExcerpt(event);
  const evidenceEntry = {
    sessionId: event.sessionId,
    eventId: event._id,
    decoyId: event.decoyId,
    observedAt: event.timestamp || new Date(),
    capturedExcerpt: excerpt,
  };

  const results = [];
  for (const { type, value } of candidates) {
    // Prevent duplicate occurrence counting if this event was already linked
    const alreadyLinked = await ThreatIndicator.exists({
      value,
      type,
      "evidenceRefs.eventId": event._id,
    });
    if (alreadyLinked) {
      continue;
    }

    const updated = await ThreatIndicator.findOneAndUpdate(
      { value, type },
      {
        $setOnInsert: {
          indicatorId: `ioc-${crypto.randomUUID()}`,
          value,
          type,
          reviewStatus: "pending",
          severity: "medium",
          sourceService: event.serviceType,
          firstSeenAt: event.timestamp || new Date(),
        },
        $inc: { occurrenceCount: 1 },
        $max: { lastSeenAt: event.timestamp || new Date() },
        $push: {
          evidenceRefs: {
            $each: [evidenceEntry],
            $slice: -20,
          },
        },
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    ).lean();

    if (updated) {
      results.push(updated);
      sessionPublisher.publishIndicatorUpdated(updated);

      // Notify users when a brand-new candidate IOC is first observed
      if (updated.occurrenceCount === 1) {
        await notificationService.notifyNewIndicator(updated).catch(() => {});
      }
    }
  }

  return results;
};

const getIndicatorDetails = async (indicatorId) => {
  const indicator = await ThreatIndicator.findOne({ indicatorId })
    .populate("evidenceRefs.sessionId", "sessionId serviceType sourceIp status startedAt")
    .populate("evidenceRefs.eventId", "eventId sequenceNumber timestamp serviceType ssh http database")
    .populate("evidenceRefs.decoyId", "decoyId name serviceType port")
    .populate("reviewedBy", "name email")
    .lean();

  if (!indicator) {
    throw new AppError(`Indicator "${indicatorId}" not found`, 404);
  }
  return indicator;
};

const reviewIndicator = async (indicatorId, { reviewStatus, reviewNotes = "" } = {}, actor, meta = {}) => {
  if (!["approved", "rejected"].includes(reviewStatus)) {
    throw new AppError('reviewStatus must be "approved" or "rejected"', 400);
  }

  const updated = await ThreatIndicator.findOneAndUpdate(
    { indicatorId },
    {
      $set: {
        reviewStatus,
        reviewNotes: String(reviewNotes || "").slice(0, 2000),
        reviewedBy: actor._id,
        reviewedAt: new Date(),
      },
    },
    { returnDocument: "after" }
  ).lean();

  if (!updated) {
    throw new AppError(`Indicator "${indicatorId}" not found`, 404);
  }

  await AuditLog.create({
    auditId: `aud-ioc-${crypto.randomUUID()}`,
    category: "ioc_review",
    action: reviewStatus === "approved" ? "IOC_APPROVED" : "IOC_REJECTED",
    description: `Marked ${updated.type.toUpperCase()} indicator "${updated.value}" as ${reviewStatus}`,
    outcome: "success",
    actorId: actor._id,
    actorEmail: actor.email,
    targetType: "indicator",
    targetId: indicatorId,
    changes: { reviewStatus, reviewNotes: updated.reviewNotes },
    ip: meta.ip || null,
    userAgent: meta.userAgent || null,
  });

  sessionPublisher.publishIndicatorUpdated(updated);
  return updated;
};

const generateRuleDraft = async (indicatorId, format = "snort", actor = null, meta = {}) => {
  const normalizedFormat = String(format).toLowerCase();
  if (!["snort", "yara"].includes(normalizedFormat)) {
    throw new AppError('format must be "snort" or "yara"', 400);
  }

  const indicator = await ThreatIndicator.findOne({ indicatorId }).lean();
  if (!indicator) {
    throw new AppError(`Indicator "${indicatorId}" not found`, 404);
  }

  const safeValue = String(indicator.value).replace(/["\\;\r\n]/g, "");
  const safeId = String(indicator.indicatorId).replace(/[^a-zA-Z0-9_]/g, "_");

  let result;
  if (normalizedFormat === "snort") {
    if (indicator.type === "ip") {
      result = {
        format: "snort",
        applicable: true,
        ruleContent: `alert ip ${safeValue} any -> $HOME_NET any (msg:"Adaptive Honeypot IOC ${safeId}"; reference:url,internal/indicators/${indicator.indicatorId}; sid:9000001; rev:1;)`,
      };
    } else {
      result = {
        format: "snort",
        applicable: true,
        ruleContent: `alert tcp any any -> $HOME_NET any (msg:"Adaptive Honeypot IOC ${safeId}"; content:"${safeValue}"; nocase; sid:9000002; rev:1;)`,
      };
    }
  } else if (indicator.type === "ip") {
    result = {
      format: "yara",
      applicable: false,
      ruleContent: null,
      reason: "YARA rules target file/payload artifacts rather than standalone IP addresses.",
    };
  } else {
    result = {
      format: "yara",
      applicable: true,
      ruleContent: `rule AdaptiveHoneypot_${safeId} {\n  meta:\n    indicator_id = "${indicator.indicatorId}"\n    source_service = "${indicator.sourceService}"\n  strings:\n    $ioc = "${safeValue}" ascii wide\n  condition:\n    $ioc\n}`,
    };
  }

  if (actor && result.applicable) {
    await AuditLog.create({
      auditId: `aud-rule-${crypto.randomUUID()}`,
      category: "ioc_review",
      action: "RULE_DRAFT_GENERATED",
      description: `Generated ${normalizedFormat.toUpperCase()} rule draft for indicator "${indicatorId}"`,
      outcome: "success",
      actorId: actor._id,
      actorEmail: actor.email,
      targetType: "indicator",
      targetId: indicatorId,
      changes: { format: normalizedFormat },
      ip: meta.ip || null,
      userAgent: meta.userAgent || null,
    }).catch(() => {});
  }

  return result;
};

module.exports = {
  listIndicators,
  getThreatSummary,
  getIndicatorDetails,
  getIndicatorEvidence,
  reviewIndicator,
  generateRuleDraft,
  ingestExtractedIndicatorsFromEvent,
};
