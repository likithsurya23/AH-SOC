const mongoose = require("mongoose");

const honeypotSessionSchema = new mongoose.Schema(
  {
    sessionId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    decoyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Decoy",
      required: true,
    },
    serviceType: {
      type: String,
      required: true,
      enum: ["ssh", "http", "database"],
    },
    sourceIp: {
      type: String,
      required: true,
      trim: true,
    },
    sourcePort: {
      type: Number,
      min: 1,
      max: 65535,
      default: null,
    },
    status: {
      type: String,
      required: true,
      enum: ["ACTIVE", "COMPLETED", "INTERRUPTED"],
      default: "ACTIVE",
    },
    sourceKind: {
      type: String,
      required: true,
      enum: ["operational", "evaluation"],
      default: "operational",
    },
    evaluationRunId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "EvaluationRun",
      default: null,
    },
    startedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    lastActivityAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    endedAt: {
      type: Date,
      default: null,
    },
    durationMs: {
      type: Number,
      min: 0,
      default: 0,
    },
    interactionCount: {
      type: Number,
      min: 0,
      default: 0,
    },
    responderModeUsed: {
      type: String,
      enum: ["rule_based", "llm_no_validation", "llm_with_validation"],
      default: "rule_based",
    },
    responderConfigId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ResponderConfig",
      default: null,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  {
    collection: "sessions",
    timestamps: true,
  }
);

honeypotSessionSchema.index({ status: 1, startedAt: -1 });
honeypotSessionSchema.index({ status: 1, lastActivityAt: -1 });
honeypotSessionSchema.index({ sourceKind: 1, startedAt: -1 });
honeypotSessionSchema.index({ serviceType: 1, status: 1, startedAt: -1 });
honeypotSessionSchema.index({ sourceIp: 1, startedAt: -1 });
honeypotSessionSchema.index({ decoyId: 1, startedAt: -1 });

module.exports = mongoose.model("HoneypotSession", honeypotSessionSchema);
