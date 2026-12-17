const mongoose = require("mongoose");

const sshEventSchema = new mongoose.Schema(
  {
    command: { type: String, trim: true, default: "" },
    workingDirectory: { type: String, default: "/" },
    exitCode: { type: Number, default: 0 },
    terminalOutput: { type: String, default: "" },
  },
  { _id: false }
);

const httpEventSchema = new mongoose.Schema(
  {
    method: {
      type: String,
      enum: ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"],
    },
    path: { type: String, default: "/" },
    queryParams: { type: mongoose.Schema.Types.Mixed, default: {} },
    headers: { type: mongoose.Schema.Types.Mixed, default: {} },
    bodySnippet: { type: String, default: "" },
    statusCode: { type: Number, min: 100, max: 599, default: 200 },
    responseBodySnippet: { type: String, default: "" },
  },
  { _id: false }
);

const databaseEventSchema = new mongoose.Schema(
  {
    engine: {
      type: String,
      enum: ["mysql", "postgresql", "mongodb", "sqlite"],
      default: "mysql",
    },
    databaseName: { type: String, default: "" },
    query: { type: String, default: "" },
    affectedRows: { type: Number, min: 0, default: 0 },
    simulatedResult: { type: String, default: "" },
  },
  { _id: false }
);

const validationResultSchema = new mongoose.Schema(
  {
    checked: { type: Boolean, default: false },
    valid: { type: Boolean, default: null },
    status: {
      type: String,
      enum: ["passed", "failed", "not_applicable"],
      default: "not_applicable",
    },
    failureReason: { type: String, default: null },
    contradictionDetected: { type: Boolean, default: false },
  },
  { _id: false }
);

const fallbackInfoSchema = new mongoose.Schema(
  {
    triggered: { type: Boolean, default: false },
    reason: { type: String, default: null },
    fallbackMode: {
      type: String,
      enum: ["rule_based", "static", null],
      default: null,
    },
  },
  { _id: false }
);

const interactionEventSchema = new mongoose.Schema(
  {
    eventId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    sessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "HoneypotSession",
      required: true,
    },
    sessionKey: {
      type: String,
      required: true,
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
    sequenceNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    timestamp: {
      type: Date,
      required: true,
      default: Date.now,
    },
    sourceIp: {
      type: String,
      required: true,
      trim: true,
    },
    ssh: {
      type: sshEventSchema,
      default: undefined,
    },
    http: {
      type: httpEventSchema,
      default: undefined,
    },
    database: {
      type: databaseEventSchema,
      default: undefined,
    },
    responderMode: {
      type: String,
      required: true,
      enum: ["rule_based", "llm_no_validation", "llm_with_validation"],
    },
    responderConfigId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ResponderConfig",
      default: null,
    },
    modelName: {
      type: String,
      trim: true,
      default: null,
    },
    modelRevision: {
      type: String,
      trim: true,
      default: null,
    },
    generatedResponse: {
      type: String,
      default: "",
    },
    expectedOutcome: {
      type: String,
      default: null,
    },
    finalResponse: {
      type: String,
      default: "",
    },
    latencyMs: {
      type: Number,
      min: 0,
      default: 0,
    },
    validation: {
      type: validationResultSchema,
      default: () => ({}),
    },
    fallback: {
      type: fallbackInfoSchema,
      default: () => ({}),
    },
  },
  {
    collection: "events",
    timestamps: true,
  }
);

interactionEventSchema.index({ sessionId: 1, sequenceNumber: 1 }, { unique: true });
interactionEventSchema.index({ sessionKey: 1, sequenceNumber: 1 });
interactionEventSchema.index({ serviceType: 1, timestamp: -1 });
interactionEventSchema.index({ sourceKind: 1, timestamp: -1 });
interactionEventSchema.index({ sourceIp: 1, timestamp: -1 });

module.exports = mongoose.model("InteractionEvent", interactionEventSchema);
