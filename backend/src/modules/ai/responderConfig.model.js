const mongoose = require("mongoose");

const responderConfigSchema = new mongoose.Schema(
  {
    configKey: {
      type: String,
      required: true,
      trim: true,
    },
    version: {
      type: Number,
      required: true,
      min: 1,
    },
    isActive: {
      type: Boolean,
      default: false,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    mode: {
      type: String,
      required: true,
      enum: ["rule_based", "llm_no_validation", "llm_with_validation"],
    },
    serviceScope: {
      type: String,
      enum: ["all", "ssh", "http", "database"],
      default: "all",
    },
    modelName: {
      type: String,
      trim: true,
      default: null,
    },
    temperature: {
      type: Number,
      min: 0,
      max: 2,
      default: 0.2,
    },
    maxTokens: {
      type: Number,
      min: 1,
      default: 512,
    },
    timeoutMs: {
      type: Number,
      min: 100,
      default: 5000,
    },
    validationEnabled: {
      type: Boolean,
      default: false,
    },
    fallbackToRuleBased: {
      type: Boolean,
      default: true,
    },
    systemPromptVersion: {
      type: String,
      trim: true,
      default: null,
    },
    parameters: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    notes: {
      type: String,
      default: "",
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    collection: "responderConfigs",
    timestamps: true,
  }
);

responderConfigSchema.index({ configKey: 1, version: 1 }, { unique: true });
responderConfigSchema.index({ isActive: 1, serviceScope: 1 });
responderConfigSchema.index(
  { isActive: 1 },
  { unique: true, partialFilterExpression: { isActive: true } }
);

module.exports = mongoose.model("ResponderConfig", responderConfigSchema);
