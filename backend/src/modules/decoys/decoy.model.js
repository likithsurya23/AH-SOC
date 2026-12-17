const mongoose = require("mongoose");

const decoySchema = new mongoose.Schema(
  {
    decoyId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    serviceType: {
      type: String,
      required: true,
      enum: ["ssh", "http", "database"],
    },
    status: {
      type: String,
      required: true,
      enum: ["online", "offline", "degraded", "not_configured"],
      default: "not_configured",
    },
    port: {
      type: Number,
      required: true,
      min: 1,
      max: 65535,
    },
    host: {
      type: String,
      default: "0.0.0.0",
      trim: true,
    },
    protocol: {
      type: String,
      enum: ["tcp", "http", "https", "postgresql", "mysql", "mongodb"],
      default: "tcp",
    },
    environment: {
      type: String,
      enum: ["production", "staging", "lab"],
      default: "lab",
    },
    containerName: {
      type: String,
      trim: true,
      default: null,
    },
    uptimeSeconds: {
      type: Number,
      default: 0,
      min: 0,
    },
    activeSessionsCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalInteractionsCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastHeartbeatAt: {
      type: Date,
      default: null,
    },
    serviceConfig: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    collection: "decoys",
    timestamps: true,
  }
);

decoySchema.index({ serviceType: 1, status: 1 });
decoySchema.index({ port: 1, host: 1 });

module.exports = mongoose.model("Decoy", decoySchema);
