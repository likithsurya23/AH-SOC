const logger = require("../../utils/logger");
const serverService = require("./server.service");

const registerServer = async (req, res, next) => {
  try {
    const result = await serverService.registerServer(req.body || {});
    res.json(result);
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Servers", "Server registration failed", { error: error.message });
      return res.status(500).json({ message: "Failed to register server" });
    }
    next(error);
  }
};

const recordHeartbeat = async (req, res, next) => {
  try {
    const result = await serverService.recordServerHeartbeat(
      req.params.serverId,
      req.body || {}
    );
    res.json(result);
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Servers", "Server heartbeat failed", { error: error.message });
      return res.status(500).json({ message: "Failed to record server heartbeat" });
    }
    next(error);
  }
};

const processSyncBatch = async (req, res, next) => {
  try {
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    const result = await serverService.processSyncBatch(req.params.serverId, items);
    res.json(result);
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Servers", "Sync batch failed", { error: error.message });
      return res.status(500).json({ message: "Failed to process sync batch" });
    }
    next(error);
  }
};

const recordControlResult = async (req, res, next) => {
  try {
    const result = await serverService.recordControlResult(
      req.params.serverId,
      req.params.requestId,
      req.body || {}
    );
    res.json(result);
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Servers", "Control result failed", { error: error.message });
      return res.status(500).json({ message: "Failed to record control result" });
    }
    next(error);
  }
};

const listServers = async (_req, res, next) => {
  try {
    const servers = await serverService.listServers();
    res.json({
      message: "Servers retrieved successfully",
      servers,
    });
  } catch (error) {
    next(error);
  }
};

const getServer = async (req, res, next) => {
  try {
    const server = await serverService.getServer(req.params.serverId);
    res.json({
      message: "Server retrieved successfully",
      server,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  registerServer,
  recordHeartbeat,
  processSyncBatch,
  recordControlResult,
  listServers,
  getServer,
};
