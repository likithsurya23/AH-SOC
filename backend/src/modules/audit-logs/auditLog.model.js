const mongoose = require("mongoose");

const auditLogSchema = new mongoose.Schema(
  {
    auditId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    category: {
      type: String,
      required: true,
      enum: ["authentication", "decoys", "configuration", "ioc_review", "system"],
    },
    action: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    outcome: {
      type: String,
      required: true,
      enum: ["success", "failure", "blocked"],
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    actorEmail: {
      type: String,
      lowercase: true,
      trim: true,
      default: null,
    },
    targetType: {
      type: String,
      trim: true,
      default: null,
    },
    targetId: {
      type: String,
      trim: true,
      default: null,
    },
    changes: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    ip: {
      type: String,
      default: null,
    },
    userAgent: {
      type: String,
      default: null,
    },
  },
  {
    collection: "auditLogs",
    timestamps: true,
  }
);

const SENSITIVE_KEY_PATTERN = /(password|token|secret|jwt|authorization|cookie|apiKey)/i;

const sanitizeAuditValue = (val) => {
  if (val === null || val === undefined) return val;
  if (Array.isArray(val)) return val.map(sanitizeAuditValue);
  if (typeof val === "object") {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = SENSITIVE_KEY_PATTERN.test(k) ? "[REDACTED]" : sanitizeAuditValue(v);
    }
    return out;
  }
  return val;
};

auditLogSchema.pre("save", function () {
  if (this.changes) {
    this.changes = sanitizeAuditValue(this.changes);
  }
});

auditLogSchema.post("save", function (doc) {
  try {
    const sessionPublisher = require("../sessions/session.publisher");
    sessionPublisher.publishAuditCreated(doc);
  } catch {
    // Publisher may not be initialized in standalone scripts
  }
});

// Enforce append-only semantics at the Mongoose middleware level
const blockMutation = function () {
  throw new Error("AuditLog records are append-only and cannot be modified or deleted.");
};

auditLogSchema.pre("updateOne", blockMutation);
auditLogSchema.pre("updateMany", blockMutation);
auditLogSchema.pre("findOneAndUpdate", blockMutation);
auditLogSchema.pre("deleteOne", blockMutation);
auditLogSchema.pre("deleteMany", blockMutation);
auditLogSchema.pre("findOneAndDelete", blockMutation);

auditLogSchema.index({ category: 1, createdAt: -1 });
auditLogSchema.index({ actorId: 1, createdAt: -1 });
auditLogSchema.index({ createdAt: -1 });

module.exports = mongoose.model("AuditLog", auditLogSchema);
