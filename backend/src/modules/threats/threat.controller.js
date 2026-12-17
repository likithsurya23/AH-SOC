const logger = require("../../utils/logger");
const threatService = require("./threat.service");

const extractMeta = (req) => ({
  ip: req.ip || req.socket?.remoteAddress || null,
  userAgent: req.get?.("user-agent") || null,
});

const listIndicators = async (req, res, next) => {
  try {
    const result = await threatService.listIndicators(req.query || {});
    res.json({
      message: "Threat indicators retrieved successfully",
      ...result,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Threats", "List indicators failed", { error: error.message });
      return res.status(500).json({ message: "Failed to list threat indicators" });
    }
    next(error);
  }
};

const getIndicatorDetails = async (req, res, next) => {
  try {
    const indicator = await threatService.getIndicatorDetails(req.params.indicatorId);
    res.json({
      message: "Threat indicator retrieved successfully",
      indicator,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Threats", "Get indicator failed", { error: error.message });
      return res.status(500).json({ message: "Failed to retrieve threat indicator" });
    }
    next(error);
  }
};

const reviewIndicator = async (req, res, next) => {
  try {
    const indicator = await threatService.reviewIndicator(
      req.params.indicatorId,
      req.body || {},
      req.user,
      extractMeta(req)
    );
    res.json({
      message: "Threat indicator review recorded successfully",
      indicator,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Threats", "Review indicator failed", { error: error.message });
      return res.status(500).json({ message: "Failed to review threat indicator" });
    }
    next(error);
  }
};

const getRuleDraft = async (req, res, next) => {
  try {
    const draft = await threatService.generateRuleDraft(
      req.params.indicatorId,
      req.query?.format || "snort",
      req.user,
      extractMeta(req)
    );
    res.json({
      message: "Detection rule draft generated",
      ...draft,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Threats", "Rule draft generation failed", { error: error.message });
      return res.status(500).json({ message: "Failed to generate rule draft" });
    }
    next(error);
  }
};

const getSummary = async (_req, res, next) => {
  try {
    const summary = await threatService.getThreatSummary();
    res.json({
      message: "Threat intelligence summary retrieved successfully",
      summary,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Threats", "Get summary failed", { error: error.message });
      return res.status(500).json({ message: "Failed to retrieve threat summary" });
    }
    next(error);
  }
};

const getIndicatorEvidence = async (req, res, next) => {
  try {
    const evidence = await threatService.getIndicatorEvidence(req.params.indicatorId);
    res.json({
      message: "Indicator evidence retrieved successfully",
      ...evidence,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Threats", "Get indicator evidence failed", { error: error.message });
      return res.status(500).json({ message: "Failed to retrieve indicator evidence" });
    }
    next(error);
  }
};

module.exports = {
  listIndicators,
  getSummary,
  getIndicatorDetails,
  getIndicatorEvidence,
  reviewIndicator,
  getRuleDraft,
};
