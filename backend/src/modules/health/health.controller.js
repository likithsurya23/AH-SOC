const env = require("../../config/env");
const { getDbStatus } = require("../../config/db");
const { getRedisStatus } = require("../../config/redis");

const getLiveness = (_req, res) => {
  res.status(200).json({
    status: "ok",
    service: "adaptive-honeypot-api",
    uptimeSeconds: Math.floor(process.uptime()),
  });
};

const getReadiness = (_req, res) => {
  const db = getDbStatus();
  const redis = getRedisStatus();
  const statusCode = db.ready ? 200 : 503;

  res.status(statusCode).json({
    status: db.ready ? "ready" : "not_ready",
    dependencies: {
      mongodb: db.status,
      redis: redis.status,
    },
  });
};

const getDetailedHealth = (_req, res) => {
  const db = getDbStatus();
  const redis = getRedisStatus();
  const mem = process.memoryUsage();

  res.status(200).json({
    status: db.ready ? "healthy" : "degraded",
    environment: env.nodeEnv,
    nodeVersion: process.version,
    uptimeSeconds: Math.floor(process.uptime()),
    memoryMb: {
      rss: Math.round(mem.rss / 1024 / 1024),
      heapUsed: Math.round(mem.heapUsed / 1024 / 1024),
    },
    dependencies: {
      mongodb: db,
      redis,
    },
  });
};

module.exports = {
  getLiveness,
  getReadiness,
  getDetailedHealth,
};
