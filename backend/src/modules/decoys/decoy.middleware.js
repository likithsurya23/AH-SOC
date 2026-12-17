const crypto = require("crypto");
const env = require("../../config/env");
const logger = require("../../utils/logger");

const safeCompare = (provided, expected) => {
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
};

const verifyDecoyHeartbeat = (req, res, next) => {
  if (!env.decoyHeartbeatSecret) {
    logger.warn("DecoyHeartbeat", "Rejected heartbeat: DECOY_HEARTBEAT_SECRET is not configured");
    return res.status(503).json({
      message: "Internal decoy heartbeat authentication is not configured",
    });
  }

  const headerToken = req.get("x-decoy-heartbeat-token");
  const authHeader = req.get("authorization");
  const bearerToken =
    authHeader && authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : null;

  const token = (headerToken || bearerToken || "").trim();

  if (!token || !safeCompare(token, env.decoyHeartbeatSecret)) {
    logger.warn("DecoyHeartbeat", "Rejected heartbeat: invalid credentials", {
      decoyId: req.params?.decoyId,
      ip: req.ip,
    });
    return res.status(401).json({
      message: "Invalid or missing decoy heartbeat credentials",
    });
  }

  next();
};

module.exports = {
  verifyDecoyHeartbeat,
};
