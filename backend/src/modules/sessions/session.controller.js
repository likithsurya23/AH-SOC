const logger = require("../../utils/logger");
const sessionService = require("./session.service");
const {
  parsePagination,
  validateCreateSessionInput,
  validateCloseSessionInput,
  validateIngestEventInput,
  validateSessionListQuery,
  validateEventListQuery,
} = require("./session.validation");

const createInternalSession = async (req, res, next) => {
  try {
    const input = validateCreateSessionInput(req.body || {});
    const session = await sessionService.createInternalSession(input, req.authorizedDecoy);
    res.status(201).json({
      message: "Session created successfully",
      session,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Sessions", "Create internal session failed", { error: error.message });
      return res.status(500).json({ message: "Failed to create session" });
    }
    next(error);
  }
};

const ingestInternalEvent = async (req, res, next) => {
  try {
    const input = validateIngestEventInput(req.body || {});
    const result = await sessionService.ingestInternalEvent(
      req.params.sessionId,
      input,
      req.authorizedDecoy
    );
    res.status(201).json({
      message: "Event ingested successfully",
      ...result,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Sessions", "Ingest event failed", { error: error.message });
      return res.status(500).json({ message: "Failed to ingest event" });
    }
    next(error);
  }
};

const closeInternalSession = async (req, res, next) => {
  try {
    const input = validateCloseSessionInput(req.body || {});
    const session = await sessionService.closeInternalSession(
      req.params.sessionId,
      input,
      req.authorizedDecoy
    );
    res.json({
      message: "Session closed successfully",
      session,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Sessions", "Close internal session failed", { error: error.message });
      return res.status(500).json({ message: "Failed to close session" });
    }
    next(error);
  }
};

const listSessions = async (req, res, next) => {
  try {
    const parsed = validateSessionListQuery(req.query || {});
    const result = await sessionService.listSessions(parsed);
    res.json({
      message: "Sessions retrieved successfully",
      ...result,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Sessions", "List sessions failed", { error: error.message });
      return res.status(500).json({ message: "Failed to list sessions" });
    }
    next(error);
  }
};

const getSessionDetails = async (req, res, next) => {
  try {
    const session = await sessionService.getSessionDetails(req.params.sessionId);
    res.json({
      message: "Session retrieved successfully",
      session,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Sessions", "Get session failed", { error: error.message });
      return res.status(500).json({ message: "Failed to retrieve session" });
    }
    next(error);
  }
};

const getSessionEvents = async (req, res, next) => {
  try {
    const pagination = parsePagination(req.query || {});
    const result = await sessionService.getSessionEvents(req.params.sessionId, pagination);
    res.json({
      message: "Session events retrieved successfully",
      ...result,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Sessions", "Get session events failed", { error: error.message });
      return res.status(500).json({ message: "Failed to retrieve session events" });
    }
    next(error);
  }
};

const listEvents = async (req, res, next) => {
  try {
    const parsed = validateEventListQuery(req.query || {});
    const result = await sessionService.listEvents(parsed);
    res.json({
      message: "Events retrieved successfully",
      ...result,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Sessions", "List events failed", { error: error.message });
      return res.status(500).json({ message: "Failed to list events" });
    }
    next(error);
  }
};

const getEventDetails = async (req, res, next) => {
  try {
    const event = await sessionService.getEventDetails(req.params.eventId);
    res.json({
      message: "Event retrieved successfully",
      event,
    });
  } catch (error) {
    if (!error.isOperational) {
      logger.error("Sessions", "Get event failed", { error: error.message });
      return res.status(500).json({ message: "Failed to retrieve event" });
    }
    next(error);
  }
};

module.exports = {
  createInternalSession,
  ingestInternalEvent,
  closeInternalSession,
  listSessions,
  getSessionDetails,
  getSessionEvents,
  listEvents,
  getEventDetails,
};
