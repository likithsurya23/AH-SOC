const crypto = require("crypto");
const EvaluationRun = require("./evaluationRun.model");
const AuditLog = require("../audit-logs/auditLog.model");
const sessionPublisher = require("../sessions/session.publisher");
const AppError = require("../../utils/appError");

const VALID_CONFIGS = [
  "rule_based",
  "llm_no_validation",
  "llm_with_validation",
  "cowrie_baseline",
];
const VALID_STATUSES = ["pending", "running", "completed", "failed"];

const listEvaluationRuns = async () => {
  return EvaluationRun.find({}).sort({ createdAt: -1 }).limit(50).lean();
};

const getEvaluationRun = async (runId) => {
  const run = await EvaluationRun.findOne({ runId }).lean();
  if (!run) {
    throw new AppError(`Evaluation run "${runId}" not found`, 404);
  }
  return run;
};

const createEvaluationRun = async (body = {}, actor) => {
  const {
    runId,
    name,
    description = "",
    datasetName,
    datasetVersion = "1.0",
    configurationsCompared = [],
    totalTestCases = 0,
    reproducibility = {},
    notes = "",
  } = body;

  if (typeof name !== "string" || !name.trim()) {
    throw new AppError("Evaluation run name is required", 400);
  }
  if (typeof datasetName !== "string" || !datasetName.trim()) {
    throw new AppError("datasetName is required", 400);
  }

  const finalRunId =
    typeof runId === "string" && runId.trim()
      ? runId.trim()
      : `eval-${crypto.randomUUID().slice(0, 12)}`;

  const run = await EvaluationRun.create({
    runId: finalRunId,
    name: name.trim(),
    description,
    datasetName: datasetName.trim(),
    datasetVersion,
    status: "running",
    configurationsCompared: configurationsCompared.filter((c) => VALID_CONFIGS.includes(c)),
    totalTestCases,
    reproducibility,
    notes,
    startedAt: new Date(),
    createdBy: actor._id,
  });

  sessionPublisher.publishEvaluationUpdated(run);
  return run;
};

const updateEvaluationRun = async (runId, body = {}) => {
  const updates = {};
  if (body.status !== undefined) {
    if (!VALID_STATUSES.includes(body.status)) {
      throw new AppError(`Invalid status "${body.status}"`, 400);
    }
    updates.status = body.status;
    if (body.status === "completed" || body.status === "failed") {
      updates.completedAt = new Date();
    }
  }
  if (Array.isArray(body.results)) {
    updates.results = body.results;
  }
  if (body.reproducibility && typeof body.reproducibility === "object") {
    updates.reproducibility = body.reproducibility;
  }
  if (typeof body.notes === "string") {
    updates.notes = body.notes;
  }

  const updated = await EvaluationRun.findOneAndUpdate(
    { runId },
    { $set: updates },
    { returnDocument: "after", runValidators: true }
  ).lean();

  if (!updated) {
    throw new AppError(`Evaluation run "${runId}" not found`, 404);
  }

  sessionPublisher.publishEvaluationUpdated(updated);
  return updated;
};

const submitRealismReview = async (runId, body = {}, actor, meta = {}) => {
  const { configuration, score, rubricNotes = "" } = body;
  if (!VALID_CONFIGS.includes(configuration)) {
    throw new AppError(`configuration must be one of: ${VALID_CONFIGS.join(", ")}`, 400);
  }
  if (typeof score !== "number" || score < 0 || score > 100 || !Number.isFinite(score)) {
    throw new AppError("score must be a number between 0 and 100", 400);
  }

  const run = await EvaluationRun.findOne({ runId });
  if (!run) {
    throw new AppError(`Evaluation run "${runId}" not found`, 404);
  }

  const resultEntry = run.results.find((r) => r.configuration === configuration);
  if (resultEntry) {
    resultEntry.metrics.replyRealismScore = score;
  }

  run.realismReviews.push({
    configuration,
    reviewerId: actor._id,
    reviewerEmail: actor.email,
    score,
    rubricNotes: String(rubricNotes || "").slice(0, 2000),
    reviewedAt: new Date(),
  });

  await run.save();

  await AuditLog.create({
    auditId: `aud-eval-${crypto.randomUUID()}`,
    category: "configuration",
    action: "EVALUATION_REALISM_REVIEWED",
    description: `Submitted realism score ${score}/100 for ${configuration} in run "${runId}"`,
    outcome: "success",
    actorId: actor._id,
    actorEmail: actor.email,
    targetType: "evaluationRun",
    targetId: runId,
    changes: { configuration, score, rubricNotes },
    ip: meta.ip || null,
    userAgent: meta.userAgent || null,
  }).catch(() => {});

  sessionPublisher.publishEvaluationUpdated(run);
  return run.toObject();
};

const exportEvaluationRun = async (runId, format = "json") => {
  const run = await getEvaluationRun(runId);
  const normalized = String(format).toLowerCase();
  if (!["json", "csv"].includes(normalized)) {
    throw new AppError('format must be "json" or "csv"', 400);
  }

  if (normalized === "json") {
    return {
      contentType: "application/json",
      filename: `${run.runId}.json`,
      body: JSON.stringify(run, null, 2),
    };
  }

  const header = [
    "runId",
    "configuration",
    "serviceType",
    "sampleCount",
    "replyRealismScore",
    "contradictionsPerSession",
    "medianLatencyMs",
    "p95LatencyMs",
    "timeoutRate",
    "fallbackRate",
    "validationPassRate",
  ].join(",");

  const rows = (run.results || []).map((r) =>
    [
      run.runId,
      r.configuration,
      r.serviceType,
      r.sampleCount,
      r.metrics?.replyRealismScore ?? "",
      r.metrics?.contradictionsPerSession ?? 0,
      r.metrics?.medianLatencyMs ?? 0,
      r.metrics?.p95LatencyMs ?? 0,
      r.metrics?.timeoutRate ?? 0,
      r.metrics?.fallbackRate ?? 0,
      r.metrics?.validationPassRate ?? "",
    ].join(",")
  );

  return {
    contentType: "text/csv",
    filename: `${run.runId}.csv`,
    body: [header, ...rows].join("\n"),
  };
};

module.exports = {
  listEvaluationRuns,
  getEvaluationRun,
  createEvaluationRun,
  updateEvaluationRun,
  submitRealismReview,
  exportEvaluationRun,
};
