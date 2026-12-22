const mongoose = require("mongoose");

const honeypotServerSchema = new mongoose.Schema(
  {
    serverId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    registrationId: {
      type: String,
      required: true,
      trim: true,
    },
    appName: {
      type: String,
      default: "AH-Server Engine",
      trim: true,
    },
    appVersion: {
      type: String,
      default: "0.3.0",
      trim: true,
    },
    environment: {
      type: String,
      default: "development",
      trim: true,
    },
    hostname: {
      type: String,
      default: "",
      trim: true,
    },
    platform: {
      type: String,
      default: "",
      trim: true,
    },
    capabilities: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: ["online", "offline", "degraded"],
      default: "online",
    },
    cpuPercent: {
      type: Number,
      default: 0,
      min: 0,
    },
    memoryPercent: {
      type: Number,
      default: 0,
      min: 0,
    },
    diskPercent: {
      type: Number,
      default: 0,
      min: 0,
    },
    uptimeSeconds: {
      type: Number,
      default: 0,
      min: 0,
    },
    pendingSyncItems: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastRegisteredAt: {
      type: Date,
      default: Date.now,
    },
    lastHeartbeatAt: {
      type: Date,
      default: null,
    },
    lastSyncAt: {
      type: Date,
      default: null,
    },
  },
  {
    collection: "honeypotServers",
    timestamps: true,
  }
);

honeypotServerSchema.index({ status: 1, lastHeartbeatAt: -1 });

module.exports = mongoose.model("HoneypotServer", honeypotServerSchema);
