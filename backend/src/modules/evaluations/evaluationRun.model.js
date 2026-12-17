const mongoose = require("mongoose");

const MAX_EMBEDDED_RESULTS = 20;

const evaluationMetricsSchema = new mongoose.Schema(
  {
    replyRealismScore: { type: Number, min: 0, max: 100, default: null },
    contradictionsPerSession: { type: Number, min: 0, default: 0 },
    medianLatencyMs: { type: Number, min: 0, default: 0 },
    p95LatencyMs: { type: Number, min: 0, default: 0 },
    timeoutRate: { type: Number, min: 0, max: 100, default: 0 },
    fallbackRate: { type: Number, min: 0, max: 100, default: 0 },
    validationPassRate: { type: Number, min: 0, max: 100, default: null },
  },
  { _id: false }
);

const embeddedEvaluationResultSchema = new mongoose.Schema(
  {
    configuration: {
      type: String,
      required: true,
      enum: [
        "rule_based",
        "llm_no_validation",
        "llm_with_validation",
        "cowrie_baseline",
      ],
    },
    responderConfigId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ResponderConfig",
      default: null,
    },
    serviceType: {
      type: String,
      enum: ["all", "ssh", "http", "database"],
      default: "all",
    },
    sampleCount: {
      type: Number,
      required: true,
      min: 0,
    },
    metrics: {
      type: evaluationMetricsSchema,
      required: true,
    },
    evaluatedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  { _id: false }
);

const evaluationRunSchema = new mongoose.Schema(
  {
    runId: {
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
    description: {
      type: String,
      default: "",
    },
    datasetName: {
      type: String,
      required: true,
      trim: true,
    },
    datasetVersion: {
      type: String,
      default: "1.0",
      trim: true,
    },
    status: {
      type: String,
      required: true,
      enum: ["pending", "running", "completed", "failed"],
      default: "pending",
    },
    configurationsCompared: {
      type: [String],
      enum: [
        "rule_based",
        "llm_no_validation",
        "llm_with_validation",
        "cowrie_baseline",
      ],
      default: [],
    },
    responderConfigIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "ResponderConfig",
      },
    ],
    totalTestCases: {
      type: Number,
      min: 0,
      default: 0,
    },
    results: {
      type: [embeddedEvaluationResultSchema],
      default: [],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length <= MAX_EMBEDDED_RESULTS,
        message: `results cannot exceed ${MAX_EMBEDDED_RESULTS} bounded experimental entries`,
      },
    },
    startedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    notes: {
      type: String,
      default: "",
    },
    reproducibility: {
      modelId: { type: String, default: null },
      modelRevision: { type: String, default: null },
      quantization: { type: String, default: null },
      temperature: { type: Number, default: null },
      maxNewTokens: { type: Number, default: null },
      timeoutSeconds: { type: Number, default: null },
      cowrieVersion: { type: String, default: null },
    },
    realismReviews: [
      {
        configuration: {
          type: String,
          enum: [
            "rule_based",
            "llm_no_validation",
            "llm_with_validation",
            "cowrie_baseline",
          ],
          required: true,
        },
        reviewerId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
          required: true,
        },
        reviewerEmail: { type: String, default: null },
        score: { type: Number, min: 0, max: 100, required: true },
        rubricNotes: { type: String, default: "" },
        reviewedAt: { type: Date, default: Date.now },
      },
    ],
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    collection: "evaluationRuns",
    timestamps: true,
  }
);

evaluationRunSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model("EvaluationRun", evaluationRunSchema);
