const AppError = require("../../utils/appError");
const logger = require("../../utils/logger");
const sessionRepository = require("./session.repository");
const sessionPublisher = require("./session.publisher");
const notificationService = require("../notifications/notification.service");
const { ingestExtractedIndicatorsFromEvent } = require("../threats/threat.service");

const createInternalSession = async (input, authorizedDecoy) => {
  if (input.decoyId !== authorizedDecoy.decoyId) {
    throw new AppError("Internal service is not authorized to create sessions for another decoy", 403);
  }
  if (input.serviceType !== authorizedDecoy.serviceType) {
    throw new AppError(
      `Service type mismatch: decoy "${authorizedDecoy.decoyId}" is configured for "${authorizedDecoy.serviceType}"`,
      403
    );
  }

  try {
    const session = await sessionRepository.createSession({
      ...input,
      decoyId: authorizedDecoy._id,
      status: "ACTIVE",
      interactionCount: 0,
    });
    sessionPublisher.publishSessionCreated(session);
    return session;
  } catch (err) {
    if (err.code === 11000) {
      throw new AppError(`Session "${input.sessionId}" already exists`, 409);
    }
    throw err;
  }
};

const ingestInternalEvent = async (sessionId, input, authorizedDecoy) => {
  const session = await sessionRepository.findSessionById(sessionId);
  if (!session) {
    throw new AppError(`Session "${sessionId}" not found`, 404);
  }

  if (!session.decoyId.equals(authorizedDecoy._id)) {
    throw new AppError("Internal service is not authorized to ingest events for this session", 403);
  }

  if (input.serviceType !== authorizedDecoy.serviceType || input.serviceType !== session.serviceType) {
    throw new AppError(
      `Event serviceType "${input.serviceType}" does not match session/decoy serviceType "${session.serviceType}"`,
      403
    );
  }

  if (session.status !== "ACTIVE") {
    throw new AppError(`Cannot ingest events into ${session.status} session`, 409);
  }

  let event;
  try {
    event = await sessionRepository.createEvent({
      ...input,
      sessionId: session._id,
      sessionKey: session.sessionId,
      decoyId: authorizedDecoy._id,
    });
  } catch (err) {
    if (err.code === 11000) {
      throw new AppError(
        `Duplicate event rejected: eventId "${input.eventId}" or sequenceNumber ${input.sequenceNumber} already exists for session "${sessionId}"`,
        409
      );
    }
    throw err;
  }

  const updatedSession = await sessionRepository.incrementSessionEventCount(
    session._id,
    event.timestamp
  );

  if (event.sourceKind === "operational") {
    try {
      await ingestExtractedIndicatorsFromEvent(event);
    } catch (iocErr) {
      logger.warn("IOCExtractor", "Failed to extract indicators from event", {
        eventId: event.eventId,
        error: iocErr.message,
      });
    }
    await notificationService.notifyAIFallbackThreshold(event).catch(() => {});
  }

  sessionPublisher.publishEventIngested(event, updatedSession || session);

  return {
    event,
    session: {
      sessionId: session.sessionId,
      interactionCount: updatedSession?.interactionCount ?? session.interactionCount + 1,
      lastActivityAt: updatedSession?.lastActivityAt ?? event.timestamp,
    },
  };
};

const closeInternalSession = async (sessionId, input, authorizedDecoy) => {
  const session = await sessionRepository.findSessionById(sessionId);
  if (!session) {
    throw new AppError(`Session "${sessionId}" not found`, 404);
  }

  if (!session.decoyId.equals(authorizedDecoy._id)) {
    throw new AppError("Internal service is not authorized to close this session", 403);
  }

  if (session.status !== "ACTIVE") {
    throw new AppError(`Session "${sessionId}" is already ${session.status}`, 409);
  }

  const durationMs = Math.max(0, input.endedAt.getTime() - session.startedAt.getTime());
  const closed = await sessionRepository.closeSession(session._id, {
    status: input.status,
    endedAt: input.endedAt,
    durationMs,
  });

  sessionPublisher.publishSessionClosed(closed);
  return closed;
};

const listSessions = async ({ filter, pagination }) => {
  const { items, total } = await sessionRepository.findSessions(filter, pagination);
  return {
    sessions: items,
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages: Math.ceil(total / pagination.limit) || 1,
    },
  };
};

const getSessionDetails = async (sessionId) => {
  const session = await sessionRepository.findSessionById(sessionId, { populateDecoy: true });
  if (!session) {
    throw new AppError(`Session "${sessionId}" not found`, 404);
  }
  return session;
};

const getSessionEvents = async (sessionId, pagination) => {
  const session = await sessionRepository.findSessionById(sessionId);
  if (!session) {
    throw new AppError(`Session "${sessionId}" not found`, 404);
  }
  const { items, total } = await sessionRepository.findEventsBySessionObjectId(
    session._id,
    pagination
  );
  return {
    sessionId: session.sessionId,
    events: items,
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages: Math.ceil(total / pagination.limit) || 1,
    },
  };
};

const listEvents = async ({ filter, pagination }) => {
  const { items, total } = await sessionRepository.findEvents(filter, pagination);
  return {
    events: items,
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages: Math.ceil(total / pagination.limit) || 1,
    },
  };
};

const getEventDetails = async (eventId) => {
  const event = await sessionRepository.findEventById(eventId);
  if (!event) {
    throw new AppError(`Event "${eventId}" not found`, 404);
  }
  return event;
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
