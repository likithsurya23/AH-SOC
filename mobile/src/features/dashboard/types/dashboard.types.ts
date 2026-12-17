import type { ComponentProps } from 'react';
import type { Ionicons } from '@expo/vector-icons';

export type IoniconName = ComponentProps<typeof Ionicons>['name'];

export type NetworkHealthStatus =
  | 'operational'
  | 'degraded'
  | 'offline'
  | 'connecting'
  | 'unknown';

export type DecoyStatus =
  | 'online'
  | 'offline'
  | 'degraded'
  | 'not-configured';

export type TimeRange = '1H' | '24H' | '7D' | '30D';
export type ServiceFilter = 'All' | 'SSH' | 'HTTP' | 'Database';

export type ResponderMode =
  | 'Rule-based responder'
  | 'LLM without validation'
  | 'LLM with state validation';

export type DashboardRouteTarget =
  | '/(protected)/(tabs)/monitor'
  | '/(protected)/(tabs)/ai-analysis'
  | '/(protected)/(tabs)/threats'
  | '/(protected)/(tabs)/more';

export interface NetworkHealth {
  status: NetworkHealthStatus;
  onlineServices: number;
  configuredServices: number;
  lastUpdated: string;
  summary: string;
  isStale?: boolean;
}

export interface DashboardStat {
  id: string;
  title: string;
  value: string;
  subtitle: string;
  icon: IoniconName;
  iconColor: string;
  bgColor: string;
  route: DashboardRouteTarget;
}

export interface QuickActionItem {
  id: string;
  label: string;
  icon: IoniconName;
  iconColor: string;
  bgColor: string;
  route?: DashboardRouteTarget;
  detailMessage?: string;
}

export type ActivityDataPoint = {
  index: number;
  label: string;
  timestamp: string;
  interactions: number;
};

export interface ActivitySeriesSummary {
  points: ActivityDataPoint[];
  totalInteractions: number;
  peakInteractions: number;
  averagePerInterval: number;
}

export interface DecoyService {
  id: string;
  name: string;
  protocol: string;
  port: number;
  status: DecoyStatus;
  activeSessions: number;
  capturedInteractions: number;
  icon: IoniconName;
}

export interface AISummary {
  responderMode: ResponderMode;
  engineStatus: 'Ready' | 'Degraded' | 'Offline';
  medianLatencyMs: number | null;
  p95LatencyMs: number | null;
  validationPassRate: number | null;
  fallbackRate: number | null;
}

export interface ThreatSeverityCount {
  severity: 'Critical' | 'High' | 'Medium' | 'Low';
  count: number;
  color: string;
}

export interface ThreatSummary {
  totalCandidateIndicators: number;
  pendingReviews: number;
  distribution: ThreatSeverityCount[];
}

export interface ActivityFeedItem {
  id: string;
  category:
    | 'session'
    | 'interaction'
    | 'ioc'
    | 'ai-fallback'
    | 'decoy-status';
  title: string;
  description: string;
  timestamp: string;
  icon: IoniconName;
  iconColor: string;
  bgColor: string;
  route: DashboardRouteTarget;
}

export interface DashboardOverviewData {
  unreadNotifications: number;
  networkHealth: NetworkHealth;
  metrics: DashboardStat[];
  decoys: DecoyService[];
  aiSummary: AISummary;
  threatSummary: ThreatSummary;
  recentActivity: ActivityFeedItem[];
}
