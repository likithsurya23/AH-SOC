const { createClient } = require("redis");
const env = require("./env");
const logger = require("../utils/logger");

let client = null;
let status = env.redisUrl ? "disconnected" : "not_configured";

const connectRedis = async () => {
  if (!env.redisUrl) {
    logger.info("Redis", "REDIS_URL not configured; skipping Redis connection");
    status = "not_configured";
    return null;
  }

  try {
    client = createClient({ url: env.redisUrl });

    client.on("error", (err) => {
      status = "error";
      logger.error("Redis", "Redis client error", { error: err.message });
    });

    client.on("ready", () => {
      status = "connected";
    });

    client.on("end", () => {
      status = "disconnected";
    });

    status = "connecting";
    await client.connect();
    status = "connected";
    logger.info("Redis", "Redis connected successfully");
    return client;
  } catch (error) {
    status = "error";
    logger.warn("Redis", "Optional Redis connection failed", {
      error: error.message,
    });
    return null;
  }
};

const disconnectRedis = async () => {
  if (!client || !client.isOpen) return;
  await client.quit();
  status = "disconnected";
  logger.info("Redis", "Redis disconnected cleanly");
};

const getRedisStatus = () => ({
  configured: Boolean(env.redisUrl),
  status,
});

module.exports = {
  connectRedis,
  disconnectRedis,
  getRedisStatus,
};
