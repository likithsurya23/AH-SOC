export const SOCKET_EVENTS = {
  SESSION_CREATED: 'session:created',
  EVENT_INGESTED: 'event:ingested',
  SESSION_CLOSED: 'session:closed',
  DECOY_HEARTBEAT: 'decoy:heartbeat',
  DECOY_UPDATED: 'decoy:updated',
  INDICATOR_UPDATED: 'indicator:updated',
  NOTIFICATION_CREATED: 'notification:created',
  NOTIFICATION_READ: 'notification:read',
  NOTIFICATION_READ_ALL: 'notification:read_all',
  EVALUATION_UPDATED: 'evaluation:updated',
  RESPONDER_UPDATED: 'responder:updated',
  AUDIT_CREATED: 'audit:created',
  SERVER_HEARTBEAT: 'server:heartbeat',
} as const;

export type SocketEventName =
  (typeof SOCKET_EVENTS)[keyof typeof SOCKET_EVENTS];
