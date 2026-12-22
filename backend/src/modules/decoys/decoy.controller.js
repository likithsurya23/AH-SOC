const logger = require("../../utils/logger");
const decoyService = require("./decoy.service");
const {
  validateListDecoysQuery,
  validateCreateDecoyInput,
  validateHeartbeatInput,
} = require("./decoy.validation");

const extractRequestMeta = (req) => ({
  ip: req.ip || req.socket?.remoteAddress || null,
  userAgent: req.get?.("user-agent") || null,
});

const listDecoys = async (req, res, next) => {
  try {
    const filter = validateListDecoysQuery(req.query || {});
    const result = await decoyService.listDecoys(filter);
    res.json({
      message: "Decoys retrieved successfully",
      ...result,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Decoys", "List decoys failed", { error: error.message });
      return res.status(500).json({ message: "Failed to list decoys" });
    }
    next(error);
  }
};

const registerDecoy = async (req, res, next) => {
  try {
    const input = validateCreateDecoyInput(req.body || {});
    const decoy = await decoyService.registerDecoy(
      input,
      req.user,
      extractRequestMeta(req)
    );
    res.status(201).json({
      message: "Decoy registered successfully",
      decoy,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Decoys", "Register decoy failed", { error: error.message });
      return res.status(500).json({ message: "Failed to register decoy" });
    }
    next(error);
  }
};

const getDecoy = async (req, res, next) => {
  try {
    const decoy = await decoyService.getDecoy(req.params.decoyId);
    res.json({
      message: "Decoy retrieved successfully",
      decoy,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Decoys", "Get decoy failed", { error: error.message });
      return res.status(500).json({ message: "Failed to retrieve decoy" });
    }
    next(error);
  }
};

const updateDecoyConfig = async (req, res, next) => {
  try {
    const decoy = await decoyService.updateDecoyConfig(
      req.params.decoyId,
      req.body || {},
      req.user,
      extractRequestMeta(req)
    );
    res.json({
      message: "Decoy configuration updated successfully",
      decoy,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Decoys", "Update decoy config failed", { error: error.message });
      return res.status(500).json({ message: "Failed to update decoy configuration" });
    }
    next(error);
  }
};

const checkDecoyHealth = async (req, res, next) => {
  try {
    const health = await decoyService.checkDecoyHealth(req.params.decoyId);
    res.json({
      message: "Decoy health retrieved successfully",
      health,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Decoys", "Health check failed", { error: error.message });
      return res.status(500).json({ message: "Failed to check decoy health" });
    }
    next(error);
  }
};

const recordHeartbeat = async (req, res, next) => {
  try {
    const input = validateHeartbeatInput(req.body || {});
    const decoy = await decoyService.recordHeartbeat(req.params.decoyId, input);
    res.json({
      message: "Heartbeat recorded successfully",
      decoy,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Decoys", "Heartbeat failed", { error: error.message });
      return res.status(500).json({ message: "Failed to record heartbeat" });
    }
    next(error);
  }
};

const handleLifecycleAction = (action) => async (req, res, next) => {
  try {
    const result = await decoyService.requestLifecycleAction(
      req.params.decoyId,
      action,
      req.user,
      extractRequestMeta(req)
    );
    res.json(result);
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Decoys", `Lifecycle action ${action} failed`, { error: error.message });
      return res.status(500).json({ message: `Failed to ${action} decoy` });
    }
    next(error);
  }
};

const deleteDecoy = async (req, res, next) => {
  try {
    const result = await decoyService.deleteDecoy(
      req.params.decoyId,
      req.user,
      extractRequestMeta(req)
    );
    res.json({
      message: "Decoy deleted successfully",
      ...result,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Decoys", "Delete decoy failed", { error: error.message });
      return res.status(500).json({ message: "Failed to delete decoy" });
    }
    next(error);
  }
};

module.exports = {
  listDecoys,
  registerDecoy,
  getDecoy,
  updateDecoyConfig,
  checkDecoyHealth,
  recordHeartbeat,
  startDecoy: handleLifecycleAction("start"),
  stopDecoy: handleLifecycleAction("stop"),
  restartDecoy: handleLifecycleAction("restart"),
  deleteDecoy,
};
