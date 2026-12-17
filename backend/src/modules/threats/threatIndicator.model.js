const mongoose = require("mongoose");

const MAX_EVIDENCE_REFS = 20;

const evidenceRefSchema = new mongoose.Schema(
  {
    sessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "HoneypotSession",
      required: true,
    },
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "InteractionEvent",
      required: true,
    },
    decoyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Decoy",
      default: null,
    },
    observedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    capturedExcerpt: {
      type: String,
      default: "",
      maxlength: 1000,
    },
  },
  { _id: false }
);

const threatIndicatorSchema = new mongoose.Schema(
  {
    indicatorId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    value: {
      type: String,
      required: true,
      trim: true,
    },
    type: {
      type: String,
      required: true,
      enum: ["ip", "domain", "url", "hash"],
    },
    reviewStatus: {
      type: String,
      required: true,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
    },
    severity: {
      type: String,
      enum: ["critical", "high", "medium", "low"],
      default: "medium",
    },
    sourceService: {
      type: String,
      required: true,
      enum: ["ssh", "http", "database"],
    },
    occurrenceCount: {
      type: Number,
      min: 1,
      default: 1,
    },
    firstSeenAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    lastSeenAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    evidenceRefs: {
      type: [evidenceRefSchema],
      required: true,
      validate: {
        validator: (arr) =>
          Array.isArray(arr) && arr.length >= 1 && arr.length <= MAX_EVIDENCE_REFS,
        message: `evidenceRefs must contain between 1 and ${MAX_EVIDENCE_REFS} bounded references`,
      },
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    reviewNotes: {
      type: String,
      default: "",
    },
  },
  {
    collection: "indicators",
    timestamps: true,
  }
);

threatIndicatorSchema.index({ value: 1, type: 1 }, { unique: true });
threatIndicatorSchema.index({ reviewStatus: 1, lastSeenAt: -1 });
threatIndicatorSchema.index({ type: 1, reviewStatus: 1 });
threatIndicatorSchema.index({ "evidenceRefs.sessionId": 1 });
threatIndicatorSchema.index({ "evidenceRefs.eventId": 1 });

module.exports = mongoose.model("ThreatIndicator", threatIndicatorSchema);
