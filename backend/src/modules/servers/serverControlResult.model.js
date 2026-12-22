const mongoose = require("mongoose");

const serverControlResultSchema = new mongoose.Schema(
  {
    serverId: {
      type: String,
      required: true,
      trim: true,
    },
    requestId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    status: {
      type: String,
      required: true,
      trim: true,
    },
    result: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    executedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    collection: "serverControlResults",
    timestamps: true,
  }
);

serverControlResultSchema.index({ serverId: 1, executedAt: -1 });

module.exports = mongoose.model("ServerControlResult", serverControlResultSchema);
