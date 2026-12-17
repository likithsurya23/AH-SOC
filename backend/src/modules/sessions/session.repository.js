const HoneypotSession = require("./honeypotSession.model");
const InteractionEvent = require("./interactionEvent.model");

const createSession = async (data) => {
  return HoneypotSession.create(data);
};

const findSessionById = async (sessionId, { populateDecoy = false } = {}) => {
  const query = HoneypotSession.findOne({ sessionId });
  if (populateDecoy) {
    query.populate("decoyId", "decoyId name serviceType status port environment");
  }
  return query;
};

const findSessions = async (filter = {}, { skip = 0, limit = 20 } = {}) => {
  const [items, total] = await Promise.all([
    HoneypotSession.find(filter)
      .sort({ startedAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate("decoyId", "decoyId name serviceType status"),
    HoneypotSession.countDocuments(filter),
  ]);
  return { items, total };
};

const incrementSessionEventCount = async (sessionObjectId, activityTimestamp) => {
  return HoneypotSession.findByIdAndUpdate(
    sessionObjectId,
    {
      $inc: { interactionCount: 1 },
      $max: { lastActivityAt: activityTimestamp },
    },
    { returnDocument: "after" }
  );
};

const closeSession = async (sessionObjectId, { status, endedAt, durationMs }) => {
  return HoneypotSession.findByIdAndUpdate(
    sessionObjectId,
    {
      $set: {
        status,
        endedAt,
        durationMs,
      },
      $max: { lastActivityAt: endedAt },
    },
    { returnDocument: "after" }
  );
};

const createEvent = async (data) => {
  return InteractionEvent.create(data);
};

const findEventById = async (eventId) => {
  return InteractionEvent.findOne({ eventId })
    .populate("sessionId", "sessionId status serviceType sourceIp sourceKind startedAt")
    .populate("decoyId", "decoyId name serviceType");
};

const findEventsBySessionObjectId = async (sessionObjectId, { skip = 0, limit = 50 } = {}) => {
  const filter = { sessionId: sessionObjectId };
  const [items, total] = await Promise.all([
    InteractionEvent.find(filter)
      .sort({ sequenceNumber: 1 })
      .skip(skip)
      .limit(limit),
    InteractionEvent.countDocuments(filter),
  ]);
  return { items, total };
};

const findEvents = async (filter = {}, { skip = 0, limit = 20 } = {}) => {
  const [items, total] = await Promise.all([
    InteractionEvent.find(filter)
      .sort({ timestamp: -1, sequenceNumber: 1 })
      .skip(skip)
      .limit(limit)
      .populate("decoyId", "decoyId name serviceType"),
    InteractionEvent.countDocuments(filter),
  ]);
  return { items, total };
};

module.exports = {
  createSession,
  findSessionById,
  findSessions,
  incrementSessionEventCount,
  closeSession,
  createEvent,
  findEventById,
  findEventsBySessionObjectId,
  findEvents,
};
