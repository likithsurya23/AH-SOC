const crypto = require("crypto");
const env = require("../../config/env");
const logger = require("../../utils/logger");
const Decoy = require("../decoys/decoy.model");

const safeCompare = (provided, expected) => {
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
};

const verifyInternalService = async (req, res, next) => {
  if (!env.internalIngestionSecret) {
    logger.warn("InternalIngestion", "Rejected request: INTERNAL_INGESTION_SECRET is not configured");
    return res.status(503).json({
      message: "Internal ingestion authentication is not configured",
    });
  }

  const headerToken = req.get("x-internal-token") || req.get("x-decoy-heartbeat-token");
  const authHeader = req.get("authorization");
  const bearerToken =
    authHeader && authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : null;

  const token = (headerToken || bearerToken || "").trim();

  if (!token || !safeCompare(token, env.internalIngestionSecret)) {
    logger.warn("InternalIngestion", "Rejected request: invalid internal service credentials", {
      ip: req.ip,
      path: req.originalUrl,
    });
    return res.status(401).json({
      message: "Invalid or missing internal service credentials",
    });
  }

  const decoyIdHeader = (req.get("x-decoy-id") || "").trim();
  if (!decoyIdHeader) {
    return res.status(403).json({
      message: "Authorized x-decoy-id header is required",
    });
  }

  try {
    const decoy = await Decoy.findOne({ decoyId: decoyIdHeader });
    if (!decoy) {
      return res.status(403).json({
        message: `Decoy "${decoyIdHeader}" is not registered or authorized`,
      });
    }
    req.authorizedDecoy = decoy;
    next();
  } catch (err) {
    logger.error("InternalIngestion", "Decoy lookup failed", { error: err.message });
    return res.status(500).json({ message: "Internal authorization check failed" });
  }
};

module.exports = {
  verifyInternalService,
};
