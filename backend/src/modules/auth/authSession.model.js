const mongoose = require("mongoose");

const authSessionSchema = new mongoose.Schema(
  {
    jti: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    tokenVersion: {
      type: Number,
      required: true,
      min: 0,
    },
    status: {
      type: String,
      enum: ["active", "revoked", "expired"],
      default: "active",
    },
    ip: {
      type: String,
      default: null,
    },
    userAgent: {
      type: String,
      default: null,
    },
    issuedAt: {
      type: Date,
      default: Date.now,
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    revokedReason: {
      type: String,
      enum: ["logout", "password_change", "admin_revoked", null],
      default: null,
    },
  },
  {
    collection: "authSessions",
    timestamps: true,
  }
);

authSessionSchema.index({ userId: 1, status: 1, issuedAt: -1 });
authSessionSchema.index({ expiresAt: 1 });

module.exports = mongoose.model("AuthSession", authSessionSchema);
