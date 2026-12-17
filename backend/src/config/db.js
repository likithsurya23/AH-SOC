const mongoose = require("mongoose");
const env = require("./env");
const logger = require("../utils/logger");

const READY_STATE_LABELS = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting",
};

let listenersRegistered = false;

function registerListeners() {
  if (listenersRegistered) return;
  listenersRegistered = true;

  mongoose.connection.on("error", (err) => {
    logger.error("DB", "MongoDB runtime error", { error: err.message });
  });

  mongoose.connection.on("disconnected", () => {
    logger.warn("DB", "MongoDB disconnected");
  });
}

const connectDB = async () => {
  registerListeners();
  try {
    logger.info("DB", "Connecting to MongoDB...");
    await mongoose.connect(env.mongoUri);
    logger.info("DB", "MongoDB connected successfully");
  } catch (error) {
    logger.error("DB", "MongoDB connection failed", { error: error.message });
    process.exit(1);
  }
};

const disconnectDB = async () => {
  if (mongoose.connection.readyState === 0) return;
  await mongoose.disconnect();
  logger.info("DB", "MongoDB disconnected cleanly");
};

const getDbStatus = () => {
  const state = mongoose.connection.readyState;
  return {
    status: READY_STATE_LABELS[state] || "unknown",
    ready: state === 1,
  };
};

module.exports = {
  connectDB,
  disconnectDB,
  getDbStatus,
};
