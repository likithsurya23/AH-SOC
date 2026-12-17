const logger = require("../../utils/logger");
const aiService = require("./ai.service");

const extractMeta = (req) => ({
  ip: req.ip || req.socket?.remoteAddress || null,
  userAgent: req.get?.("user-agent") || null,
});

const getConfig = async (_req, res, next) => {
  try {
    const result = await aiService.getResponderConfig();
    res.json({
      message: "Responder configuration retrieved successfully",
      ...result,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("AI", "Get responder config failed", { error: error.message });
      return res.status(500).json({ message: "Failed to retrieve responder configuration" });
    }
    next(error);
  }
};

const updateConfig = async (req, res, next) => {
  try {
    const config = await aiService.updateResponderConfig(
      req.body || {},
      req.user,
      extractMeta(req)
    );
    res.json({
      message: "Responder configuration updated successfully",
      config,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("AI", "Update responder config failed", { error: error.message });
      return res.status(500).json({ message: "Failed to update responder configuration" });
    }
    next(error);
  }
};

const getPerformance = async (req, res, next) => {
  try {
    const range = (req.query?.range || "24H").toUpperCase();
    const result = await aiService.getPerformanceMetrics(range);
    res.json({
      message: "AI performance metrics retrieved successfully",
      ...result,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("AI", "Get AI performance failed", { error: error.message });
      return res.status(500).json({ message: "Failed to load AI performance metrics" });
    }
    next(error);
  }
};

const getStatus = async (_req, res, next) => {
  try {
    const result = await aiService.getResponderStatus();
    res.json({
      message: "Responder status retrieved successfully",
      ...result,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("AI", "Get responder status failed", { error: error.message });
      return res.status(500).json({ message: "Failed to retrieve responder status" });
    }
    next(error);
  }
};

const getResponses = async (req, res, next) => {
  try {
    const result = await aiService.getResponseHistory(req.query || {});
    res.json({
      message: "Responder history retrieved successfully",
      ...result,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("AI", "Get response history failed", { error: error.message });
      return res.status(500).json({ message: "Failed to retrieve response history" });
    }
    next(error);
  }
};

module.exports = {
  getStatus,
  getConfig,
  updateConfig,
  getPerformance,
  getResponses,
};
