const logger = require("../../utils/logger");
const evaluationService = require("./evaluation.service");

const extractMeta = (req) => ({
  ip: req.ip || req.socket?.remoteAddress || null,
  userAgent: req.get?.("user-agent") || null,
});

const listRuns = async (_req, res, next) => {
  try {
    const runs = await evaluationService.listEvaluationRuns();
    res.json({
      message: "Evaluation runs retrieved successfully",
      runs,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Evaluations", "List runs failed", { error: error.message });
      return res.status(500).json({ message: "Failed to load evaluation runs" });
    }
    next(error);
  }
};

const getRun = async (req, res, next) => {
  try {
    const run = await evaluationService.getEvaluationRun(req.params.runId);
    res.json({
      message: "Evaluation run retrieved successfully",
      run,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Evaluations", "Get run failed", { error: error.message });
      return res.status(500).json({ message: "Failed to load evaluation run" });
    }
    next(error);
  }
};

const createRun = async (req, res, next) => {
  try {
    const run = await evaluationService.createEvaluationRun(req.body || {}, req.user);
    res.status(201).json({
      message: "Evaluation run created successfully",
      run,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Evaluations", "Create run failed", { error: error.message });
      return res.status(500).json({ message: "Failed to create evaluation run" });
    }
    next(error);
  }
};

const updateRun = async (req, res, next) => {
  try {
    const run = await evaluationService.updateEvaluationRun(req.params.runId, req.body || {});
    res.json({
      message: "Evaluation run updated successfully",
      run,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Evaluations", "Update run failed", { error: error.message });
      return res.status(500).json({ message: "Failed to update evaluation run" });
    }
    next(error);
  }
};

const submitRealism = async (req, res, next) => {
  try {
    const run = await evaluationService.submitRealismReview(
      req.params.runId,
      req.body || {},
      req.user,
      extractMeta(req)
    );
    res.json({
      message: "Realism review recorded successfully",
      run,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Evaluations", "Submit realism failed", { error: error.message });
      return res.status(500).json({ message: "Failed to submit realism review" });
    }
    next(error);
  }
};

const exportRun = async (req, res, next) => {
  try {
    const exported = await evaluationService.exportEvaluationRun(
      req.params.runId,
      req.query?.format || "json"
    );
    res.setHeader("Content-Type", exported.contentType);
    res.setHeader("Content-Disposition", `attachment; filename="${exported.filename}"`);
    res.send(exported.body);
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Evaluations", "Export run failed", { error: error.message });
      return res.status(500).json({ message: "Failed to export evaluation run" });
    }
    next(error);
  }
};

module.exports = {
  listRuns,
  getRun,
  createRun,
  updateRun,
  submitRealism,
  exportRun,
};
