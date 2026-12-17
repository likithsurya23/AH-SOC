const crypto = require("crypto");
const AuditLog = require("../audit-logs/auditLog.model");
const logger = require("../../utils/logger");

/**
 * Record an authentication audit event in structured logs and the append-only auditLogs collection.
 * Never includes passwords, hashes, or JWT tokens.
 */
const recordAuthAudit = async ({
  event,
  outcome,
  userId = null,
  email = null,
  ip = null,
  userAgent = null,
  reason = null,
}) => {
  logger.info("AuthAudit", event, {
    outcome,
    userId: userId ? String(userId) : undefined,
    email: email || undefined,
    ip: ip || undefined,
    reason: reason || undefined,
  });

  try {
    await AuditLog.create({
      auditId: `aud-auth-${crypto.randomUUID()}`,
      category: "authentication",
      action: event,
      description: reason ? `${event}: ${reason}` : event,
      outcome,
      actorId: userId,
      actorEmail: email,
      targetType: "user",
      targetId: userId ? String(userId) : email || null,
      changes: reason ? { reason } : null,
      ip,
      userAgent,
    });
  } catch (err) {
    logger.warn("AuthAudit", "Failed to persist auth audit event", {
      event,
      error: err.message,
    });
  }
};

module.exports = {
  recordAuthAudit,
};
