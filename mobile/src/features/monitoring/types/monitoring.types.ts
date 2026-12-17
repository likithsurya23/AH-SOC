export type HoneypotServiceType = 'SSH' | 'HTTP' | 'Database';
export type ServiceFilter = 'All' | HoneypotServiceType;
export type MonitorTab = 'live' | 'history';
export type SessionStatus = 'Active' | 'Completed';
export type HistoryStatusFilter = 'All' | SessionStatus;
export type ConnectionState = 'connected' | 'connecting' | 'offline';

export interface HoneypotSession {
  id: string;
  service: HoneypotServiceType;
  serviceName: string;
  sourceIp: string;
  status: SessionStatus;
  interactionCount: number;
  startTime: string;
  duration: string;
}
