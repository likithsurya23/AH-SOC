import { useCallback, useEffect, useMemo, useState } from 'react';
import apiClient from '@/services/api/client';
import { getApiErrorMessage } from '@/services/api/api-error';
import { useSocketSync } from '@/services/socket/SocketProvider';
import type {
  ConnectionState,
  HistoryStatusFilter,
  HoneypotServiceType,
  HoneypotSession,
  MonitorTab,
  ServiceFilter,
} from '../types/monitoring.types';

interface BackendSession {
  sessionId: string;
  serviceType: 'ssh' | 'http' | 'database';
  sourceIp: string;
  status: 'ACTIVE' | 'COMPLETED' | 'INTERRUPTED';
  interactionCount: number;
  durationMs: number;
  startedAt: string;
  decoyId?: { name?: string } | string | null;
}

function mapService(s: BackendSession['serviceType']): HoneypotServiceType {
  if (s === 'ssh') return 'SSH';
  if (s === 'http') return 'HTTP';
  return 'Database';
}

function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
}

function mapSession(raw: BackendSession): HoneypotSession {
  const started = new Date(raw.startedAt);
  const elapsedMs =
    raw.status === 'ACTIVE'
      ? Math.max(0, Date.now() - started.getTime())
      : raw.durationMs ?? 0;
  const service = mapService(raw.serviceType);
  const decoyName =
    typeof raw.decoyId === 'object' && raw.decoyId?.name
      ? raw.decoyId.name
      : `${service} Honeypot`;

  return {
    id: raw.sessionId,
    service,
    serviceName: decoyName,
    sourceIp: raw.sourceIp,
    status: raw.status === 'ACTIVE' ? 'Active' : 'Completed',
    interactionCount: raw.interactionCount ?? 0,
    duration: formatDuration(elapsedMs),
    startTime: Number.isNaN(started.getTime())
      ? raw.startedAt
      : started.toLocaleString(),
  };
}

export function useSessions() {
  const [sessions, setSessions] = useState<HoneypotSession[]>([]);
  const [tab, setTab] = useState<MonitorTab>('live');
  const [searchQuery, setSearchQuery] = useState('');
  const [serviceFilter, setServiceFilter] = useState<ServiceFilter>('All');
  const [historyStatusFilter, setHistoryStatusFilter] =
    useState<HistoryStatusFilter>('All');
  const [connectionState, setConnectionState] =
    useState<ConnectionState>('connecting');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadSessions = useCallback(async (isRefresh = false) => {
    try {
      setError(null);
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      const { data } = await apiClient.get<{ sessions: BackendSession[] }>('/sessions', {
        params: { sourceKind: 'operational', limit: 100 },
      });
      setSessions(data.sessions.map(mapSession));
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadSessions(false);
  }, [loadSessions]);

  const { isConnected } = useSocketSync(
    ['session:created', 'event:ingested', 'session:closed'],
    () => {
      void loadSessions(true);
    },
    () => {
      void loadSessions(true);
    }
  );

  useEffect(() => {
    if (isConnected) {
      setConnectionState('connected');
    } else if (error) {
      setConnectionState('offline');
    } else {
      setConnectionState('connecting');
    }
  }, [error, isConnected]);

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return sessions.filter((session) => {
      if (tab === 'live' && session.status !== 'Active') {
        return false;
      }
      if (
        tab === 'history' &&
        historyStatusFilter !== 'All' &&
        session.status !== historyStatusFilter
      ) {
        return false;
      }
      if (serviceFilter !== 'All' && session.service !== serviceFilter) {
        return false;
      }
      if (q) {
        const matchesIp = session.sourceIp.toLowerCase().includes(q);
        const matchesId = session.id.toLowerCase().includes(q);
        if (!matchesIp && !matchesId) {
          return false;
        }
      }
      return true;
    });
  }, [historyStatusFilter, searchQuery, serviceFilter, sessions, tab]);

  const refresh = useCallback(() => {
    void loadSessions(true);
  }, [loadSessions]);

  return {
    sessions: filteredSessions,
    tab,
    searchQuery,
    serviceFilter,
    historyStatusFilter,
    connectionState,
    loading,
    refreshing,
    error,
    setTab,
    setSearchQuery,
    setServiceFilter,
    setHistoryStatusFilter,
    refresh,
  };
}
