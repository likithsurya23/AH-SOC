const logger = require("../../utils/logger");

let socketServer = null;

/**
 * Attach a Socket.IO server instance for real-time session and event broadcasts.
 */
const setSocketServer = (io) => {
  socketServer = io;
};

const emitSafe = (channel, payload) => {
  if (!socketServer) return;
  try {
    socketServer.emit(channel, payload);
  } catch (err) {
    logger.warn("SessionPublisher", `Failed to emit ${channel}`, { error: err.message });
  }
};

const publishSessionCreated = (session) => {
  emitSafe("session:created", {
    sessionId: session.sessionId,
    serviceType: session.serviceType,
    sourceIp: session.sourceIp,
    status: session.status,
    sourceKind: session.sourceKind,
    startedAt: session.startedAt,
  });
};

const publishEventIngested = (event, session) => {
  emitSafe("event:ingested", {
    eventId: event.eventId,
    sessionId: session.sessionId,
    sequenceNumber: event.sequenceNumber,
    serviceType: event.serviceType,
    sourceIp: event.sourceIp,
    responderMode: event.responderMode,
    latencyMs: event.latencyMs,
    timestamp: event.timestamp,
    interactionCount: session.interactionCount,
  });
};

const publishSessionClosed = (session) => {
  emitSafe("session:closed", {
    sessionId: session.sessionId,
    serviceType: session.serviceType,
    status: session.status,
    endedAt: session.endedAt,
    durationMs: session.durationMs,
    interactionCount: session.interactionCount,
  });
};

const publishDecoyHeartbeat = (decoy) => {
  if (!decoy) return;
  emitSafe("decoy:heartbeat", {
    decoyId: decoy.decoyId,
    serviceType: decoy.serviceType,
    status: decoy.status,
    uptimeSeconds: decoy.uptimeSeconds,
    activeSessionsCount: decoy.activeSessionsCount,
    totalInteractionsCount: decoy.totalInteractionsCount,
    lastHeartbeatAt: decoy.lastHeartbeatAt,
  });
};

const publishIndicatorUpdated = (indicator) => {
  if (!indicator) return;
  emitSafe("indicator:updated", {
    indicatorId: indicator.indicatorId,
    value: indicator.value,
    type: indicator.type,
    reviewStatus: indicator.reviewStatus,
    occurrenceCount: indicator.occurrenceCount,
    sourceService: indicator.sourceService,
    lastSeenAt: indicator.lastSeenAt,
  });
};

const publishNotificationCreated = (recipientId, notification) => {
  if (!socketServer || !notification) return;
  try {
    socketServer.to(`user:${String(recipientId)}`).emit("notification:created", {
      notificationId: notification.notificationId,
      category: notification.category,
      severity: notification.severity,
      title: notification.title,
      description: notification.description,
      isRead: notification.isRead,
      createdAt: notification.createdAt,
      deepLink: notification.deepLink,
    });
  } catch (err) {
    logger.warn("SessionPublisher", "Failed to emit notification:created", {
      error: err.message,
    });
  }
};

const publishNotificationRead = (recipientId, notificationId) => {
  if (!socketServer || !recipientId) return;
  try {
    socketServer.to(`user:${String(recipientId)}`).emit("notification:read", {
      notificationId,
    });
  } catch (err) {
    logger.warn("SessionPublisher", "Failed to emit notification:read", {
      error: err.message,
    });
  }
};

const publishNotificationReadAll = (recipientId) => {
  if (!socketServer || !recipientId) return;
  try {
    socketServer.to(`user:${String(recipientId)}`).emit("notification:read_all", {
      readAt: new Date().toISOString(),
    });
  } catch (err) {
    logger.warn("SessionPublisher", "Failed to emit notification:read_all", {
      error: err.message,
    });
  }
};

const publishEvaluationUpdated = (run) => {
  if (!run) return;
  emitSafe("evaluation:updated", {
    runId: run.runId,
    name: run.name,
    status: run.status,
    totalTestCases: run.totalTestCases,
    resultsCount: Array.isArray(run.results) ? run.results.length : 0,
    completedAt: run.completedAt || null,
  });
};

const publishDecoyUpdated = (decoy) => {
  if (!decoy) return;
  emitSafe("decoy:updated", {
    decoyId: decoy.decoyId,
    serviceType: decoy.serviceType,
    status: decoy.status,
    port: decoy.port,
    host: decoy.host,
    updatedAt: decoy.updatedAt || new Date().toISOString(),
  });
};

const publishResponderUpdated = (config) => {
  if (!config) return;
  emitSafe("responder:updated", {
    configKey: config.configKey,
    version: config.version,
    mode: config.mode,
    name: config.name,
    validationEnabled: config.validationEnabled,
    updatedAt: config.createdAt || new Date().toISOString(),
  });
};

const publishAuditCreated = (audit) => {
  if (!audit) return;
  emitSafe("audit:created", {
    auditId: audit.auditId,
    category: audit.category,
    action: audit.action,
    outcome: audit.outcome,
    actorEmail: audit.actorEmail,
    createdAt: audit.createdAt || new Date().toISOString(),
  });
};

const publishServerHeartbeat = (server) => {
  if (!server) return;
  emitSafe("server:heartbeat", {
    serverId: server.serverId,
    status: server.status,
    cpuPercent: server.cpuPercent,
    memoryPercent: server.memoryPercent,
    diskPercent: server.diskPercent,
    uptimeSeconds: server.uptimeSeconds,
    pendingSyncItems: server.pendingSyncItems,
    lastHeartbeatAt: server.lastHeartbeatAt,
  });
};

module.exports = {
  setSocketServer,
  publishSessionCreated,
  publishEventIngested,
  publishSessionClosed,
  publishDecoyHeartbeat,
  publishDecoyUpdated,
  publishIndicatorUpdated,
  publishNotificationCreated,
  publishNotificationRead,
  publishNotificationReadAll,
  publishEvaluationUpdated,
  publishResponderUpdated,
  publishAuditCreated,
  publishServerHeartbeat,
};
