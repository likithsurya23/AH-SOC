const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema(
  {
    notificationId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    category: {
      type: String,
      required: true,
      enum: ["ioc_review", "decoy_status", "ai_responder", "system_alert"],
    },
    severity: {
      type: String,
      enum: ["info", "warning", "critical"],
      default: "info",
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    isRead: {
      type: Boolean,
      default: false,
    },
    readAt: {
      type: Date,
      default: null,
    },
    resourceType: {
      type: String,
      enum: ["session", "indicator", "decoy", "responder", "system", null],
      default: null,
    },
    resourceId: {
      type: String,
      default: null,
    },
    deepLink: {
      type: String,
      default: null,
    },
  },
  {
    collection: "notifications",
    timestamps: true,
  }
);

notificationSchema.index({ recipientId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ category: 1, createdAt: -1 });

module.exports = mongoose.model("Notification", notificationSchema);
