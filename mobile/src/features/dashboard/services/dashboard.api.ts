import apiClient from '@/services/api/client';
import type {
  ActivityFeedItem,
  ActivitySeriesSummary,
  DashboardOverviewData,
  DecoyService,
  DecoyStatus,
  NetworkHealthStatus,
  ResponderMode,
  ServiceFilter,
  TimeRange,
} from '../types/dashboard.types';

interface BackendDashboardOverview {
  generatedAt: string;
  unreadNotificationsCount: number;
  networkHealth: {
    status: NetworkHealthStatus;
    onlineCount: number;
    configuredCount: number;
    totalDecoys: number;
    isStale?: boolean;
    lastUpdatedAt: string;
  };
  overview: {
    activeSessions: number;
    totalInteractions: number;
    candidateIndicators: number;
    activeDecoys: number;
  };
  decoys: Array<{
    decoyId: string;
    name: string;
    serviceType: 'ssh' | 'http' | 'database';
    status: 'online' | 'offline' | 'degraded' | 'not_configured';
    port: number;
    activeSessionsCount: number;
    totalInteractionsCount: number;
  }>;
  aiPerformance: {
    mode: string;
    status: string;
    totalResponses: number;
    medianLatencyMs: number | null;
    p95LatencyMs: number | null;
    validationPassRate: number | null;
    fallbackRate: number | null;
  };
  threatIntelligence: {
    totalIndicators: number;
    pendingReviews: number;
    severityDistribution: {
      critical: number;
      high: number;
      medium: number;
      low: number;
    };
  };
  recentActivity: Array<{
    id: string;
    type: string;
    title: string;
    description: string;
    timestamp: string;
  }>;
}

interface BackendActivityResponse {
  points: Array<{
    timestamp: string;
    label: string;
    count: number;
  }>;
  summary: {
    total: number;
    peak: number;
    average: number;
  };
}

function mapResponderMode(mode: string): ResponderMode {
  if (mode === 'llm_with_validation') return 'LLM with state validation';
  if (mode === 'llm_no_validation') return 'LLM without validation';
  return 'Rule-based responder';
}

function mapDecoyStatus(status: string): DecoyStatus {
  if (status === 'not_configured') return 'not-configured';
  if (status === 'online' || status === 'offline' || status === 'degraded') {
    return status;
  }
  return 'offline';
}

function formatShortTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

interface BackendServerSummary {
  serverId: string;
  effectiveStatus?: 'online' | 'offline' | 'degraded';
  status?: 'online' | 'offline' | 'degraded';
}

export async function fetchDashboardOverview(): Promise<DashboardOverviewData> {
  const [{ data }, serversRes] = await Promise.all([
    apiClient.get<BackendDashboardOverview>('/dashboard/overview'),
    apiClient
      .get<{ servers: BackendServerSummary[] }>('/servers')
      .catch(() => ({ data: { servers: [] as BackendServerSummary[] } })),
  ]);
  const servers = serversRes.data?.servers || [];
  const onlineServers = servers.filter(
    (s) => (s.effectiveStatus || s.status) === 'online'
  ).length;
  const runtimeSummary =
    servers.length === 0
      ? 'Runtime: Not registered'
      : `Runtime: ${onlineServers}/${servers.length} online`;

  const decoys: DecoyService[] = data.decoys.map((d) => ({
    id: d.decoyId,
    name: d.name,
    protocol: d.serviceType.toUpperCase(),
    port: d.port,
    status: mapDecoyStatus(d.status),
    activeSessions: d.activeSessionsCount ?? 0,
    capturedInteractions: d.totalInteractionsCount ?? 0,
    icon:
      d.serviceType === 'ssh'
        ? 'terminal-outline'
        : d.serviceType === 'http'
          ? 'globe-outline'
          : 'server-outline',
  }));

  const recentActivity: ActivityFeedItem[] = data.recentActivity.map((item) => {
    const isIoc = item.type === 'indicator';
    const isDecoy = item.type === 'decoy';
    return {
      id: item.id,
      category: isIoc ? 'ioc' : isDecoy ? 'decoy-status' : 'session',
      title: item.title,
      description: item.description,
      timestamp: formatShortTime(item.timestamp),
      icon: isIoc
        ? 'shield-outline'
        : isDecoy
          ? 'server-outline'
          : 'pulse-outline',
      iconColor: isIoc ? '#D71920' : isDecoy ? '#4B5563' : '#059669',
      bgColor: isIoc ? '#FEE2E2' : isDecoy ? '#F3F4F6' : '#D1FAE5',
      route: isIoc
        ? '/(protected)/(tabs)/threats'
        : isDecoy
          ? '/(protected)/(tabs)/more'
          : '/(protected)/(tabs)/monitor',
    };
  });

  const engineStatus =
    data.aiPerformance.status === 'active'
      ? 'Ready'
      : data.aiPerformance.status === 'degraded'
        ? 'Degraded'
        : 'Offline';

  return {
    unreadNotifications: data.unreadNotificationsCount ?? 0,
    networkHealth: {
      status: data.networkHealth.status,
      onlineServices: data.networkHealth.onlineCount,
      configuredServices: data.networkHealth.configuredCount,
      lastUpdated: formatShortTime(data.networkHealth.lastUpdatedAt),
      isStale: Boolean(data.networkHealth.isStale),
      summary:
        data.networkHealth.totalDecoys === 0
          ? `No decoy services registered yet · ${runtimeSummary}`
          : data.networkHealth.isStale
            ? `${data.networkHealth.onlineCount} of ${data.networkHealth.configuredCount} decoys online (heartbeat stale) · ${runtimeSummary}`
            : `${data.networkHealth.onlineCount} of ${data.networkHealth.configuredCount} configured decoys online · ${runtimeSummary}`,
    },
    metrics: [
      {
        id: 'active-sessions',
        title: 'Active Sessions',
        value: String(data.overview.activeSessions),
        subtitle: 'Live honeypot connections',
        icon: 'pulse-outline',
        iconColor: '#059669',
        bgColor: '#D1FAE5',
        route: '/(protected)/(tabs)/monitor',
      },
      {
        id: 'captured-interactions',
        title: 'Captured Interactions',
        value: String(data.overview.totalInteractions),
        subtitle: 'Operational event logs',
        icon: 'terminal-outline',
        iconColor: '#2563EB',
        bgColor: '#DBEAFE',
        route: '/(protected)/(tabs)/monitor',
      },
      {
        id: 'candidate-iocs',
        title: 'Candidate IOCs',
        value: String(data.overview.candidateIndicators),
        subtitle: `${data.threatIntelligence.pendingReviews} pending admin review`,
        icon: 'shield-outline',
        iconColor: '#D71920',
        bgColor: '#FEE2E2',
        route: '/(protected)/(tabs)/threats',
      },
      {
        id: 'active-decoys',
        title: 'Active Decoys',
        value: `${data.overview.activeDecoys} / ${data.networkHealth.totalDecoys}`,
        subtitle: 'Verified runtime status',
        icon: 'server-outline',
        iconColor: '#D97706',
        bgColor: '#FEF3C7',
        route: '/(protected)/(tabs)/more',
      },
    ],
    decoys,
    aiSummary: {
      responderMode: mapResponderMode(data.aiPerformance.mode),
      engineStatus,
      medianLatencyMs: data.aiPerformance.medianLatencyMs,
      p95LatencyMs: data.aiPerformance.p95LatencyMs,
      validationPassRate: data.aiPerformance.validationPassRate,
      fallbackRate: data.aiPerformance.fallbackRate,
    },
    threatSummary: {
      totalCandidateIndicators: data.threatIntelligence.totalIndicators,
      pendingReviews: data.threatIntelligence.pendingReviews,
      distribution: [
        {
          severity: 'Critical',
          count: data.threatIntelligence.severityDistribution.critical,
          color: '#DC2626',
        },
        {
          severity: 'High',
          count: data.threatIntelligence.severityDistribution.high,
          color: '#EA580C',
        },
        {
          severity: 'Medium',
          count: data.threatIntelligence.severityDistribution.medium,
          color: '#D97706',
        },
        {
          severity: 'Low',
          count: data.threatIntelligence.severityDistribution.low,
          color: '#2563EB',
        },
      ],
    },
    recentActivity,
  };
}

export async function fetchActivitySeries(
  timeRange: TimeRange,
  serviceFilter: ServiceFilter
): Promise<ActivitySeriesSummary> {
  const { data } = await apiClient.get<BackendActivityResponse>('/dashboard/activity', {
    params: {
      range: timeRange,
      service: serviceFilter.toLowerCase(),
    },
  });

  return {
    points: data.points.map((pt, index) => ({
      index,
      label: formatShortTime(pt.timestamp),
      timestamp: formatShortTime(pt.timestamp),
      interactions: pt.count,
    })),
    totalInteractions: data.summary.total,
    peakInteractions: data.summary.peak,
    averagePerInterval: data.summary.average,
  };
}
