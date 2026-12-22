require("dotenv").config();

function parsePositiveInt(value, fallback, name) {
  if (value === undefined || value === "") return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`Invalid environment variable ${name}: must be a positive integer`);
  }
  return parsed;
}

function validateEnv() {
  const missing = [];
  if (!process.env.MONGO_URI || !process.env.MONGO_URI.trim()) {
    missing.push("MONGO_URI");
  }
  if (!process.env.JWT_SECRET || !process.env.JWT_SECRET.trim()) {
    missing.push("JWT_SECRET");
  }
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(", ")}`);
  }

  const port = parsePositiveInt(process.env.PORT, 5000, "PORT");
  if (port > 65535) {
    throw new Error("Invalid environment variable PORT: must be <= 65535");
  }

  const corsRaw = (process.env.CORS_ORIGINS || "*").trim();
  const corsOrigins =
    corsRaw === "*"
      ? "*"
      : corsRaw
          .split(",")
          .map((o) => o.trim())
          .filter(Boolean);

  return {
    nodeEnv: process.env.NODE_ENV || "development",
    port,
    mongoUri: process.env.MONGO_URI.trim(),
    jwtSecret: process.env.JWT_SECRET.trim(),
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || "7d",
    decoyHeartbeatSecret: (process.env.DECOY_HEARTBEAT_SECRET || "").trim(),
    internalIngestionSecret: (
      process.env.INTERNAL_INGESTION_SECRET ||
      process.env.DECOY_HEARTBEAT_SECRET ||
      ""
    ).trim(),
    honeypotRuntimeUrl: (process.env.HONEYPOT_RUNTIME_URL || "").trim().replace(/\/+$/, ""),
    socApiKey: (process.env.SOC_API_KEY || "").trim(),
    socSharedSecret: (process.env.SOC_SHARED_SECRET || "").trim(),
    socSignatureTtlSeconds: parsePositiveInt(
      process.env.SOC_SIGNATURE_TTL_SECONDS,
      300,
      "SOC_SIGNATURE_TTL_SECONDS"
    ),
    honeypotRuntimeTimeoutMs: parsePositiveInt(
      process.env.HONEYPOT_RUNTIME_TIMEOUT_MS,
      5000,
      "HONEYPOT_RUNTIME_TIMEOUT_MS"
    ),
    serverHeartbeatStaleSeconds: parsePositiveInt(
      process.env.SERVER_HEARTBEAT_STALE_SECONDS,
      90,
      "SERVER_HEARTBEAT_STALE_SECONDS"
    ),
    redisUrl: process.env.REDIS_URL ? process.env.REDIS_URL.trim() : "",
    corsOrigins,
    bodyLimit: process.env.BODY_LIMIT || "100kb",
    rateLimitWindowMs: parsePositiveInt(
      process.env.RATE_LIMIT_WINDOW_MS,
      15 * 60 * 1000,
      "RATE_LIMIT_WINDOW_MS"
    ),
    rateLimitMax: parsePositiveInt(
      process.env.RATE_LIMIT_MAX,
      200,
      "RATE_LIMIT_MAX"
    ),
  };
}

const env = validateEnv();

module.exports = env;
