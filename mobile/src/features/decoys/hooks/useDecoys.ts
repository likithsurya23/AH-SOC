import { useCallback, useEffect, useMemo, useState } from 'react';
import apiClient from '@/services/api/client';
import { getApiErrorMessage } from '@/services/api/api-error';
import { useSocketSync } from '@/services/socket/SocketProvider';
import type {
  DecoyItem,
  DecoyOperationalStatus,
  DecoyServiceType,
  DecoySummaryCounts,
} from '../types/decoy.types';

export interface BackendDecoy {
  decoyId: string;
  name: string;
  serviceType: 'ssh' | 'http' | 'database';
  status: 'online' | 'offline' | 'degraded' | 'not_configured';
  port: number;
  host?: string;
  protocol?: string;
  environment?: string;
  containerName?: string | null;
  uptimeSeconds?: number;
  serviceConfig?: Record<string, unknown>;
}

function mapStatus(status: BackendDecoy['status']): DecoyOperationalStatus {
  if (status === 'online') return 'Online';
  if (status === 'degraded') return 'Degraded';
  if (status === 'offline') return 'Offline';
  return 'Not Configured';
}

function mapServiceType(type: BackendDecoy['serviceType']): DecoyServiceType {
  if (type === 'ssh') return 'SSH';
  if (type === 'http') return 'HTTP';
  return 'Database';
}

function formatUptime(seconds: number): string {
  if (!seconds || seconds <= 0) return '0s';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export function mapBackendDecoy(d: BackendDecoy): DecoyItem {
  const configFields = Object.entries(d.serviceConfig || {}).map(([k, v]) => ({
    label: k,
    value: String(v),
  }));

  return {
    id: d.decoyId,
    name: d.name,
    serviceType: mapServiceType(d.serviceType),
    status: mapStatus(d.status),
    port: d.port ?? null,
    uptime: formatUptime(d.uptimeSeconds ?? 0),
    deployment: {
      containerName: d.containerName || 'Not assigned',
      image: d.protocol ? `${d.serviceType} (${d.protocol})` : d.serviceType,
      hostNode: d.host || '0.0.0.0',
    },
    backendControlSupported: true,
    configFields,
  };
}

export function useDecoys() {
  const [decoys, setDecoys] = useState<DecoyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDecoys = useCallback(async (isRefresh = false) => {
    try {
      setError(null);
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      const { data } = await apiClient.get<{ decoys: BackendDecoy[] }>('/decoys');
      setDecoys(data.decoys.map(mapBackendDecoy));
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadDecoys(false);
  }, [loadDecoys]);

  useSocketSync(
    [
      'decoy:heartbeat',
      'decoy:updated',
      'server:heartbeat',
      'session:created',
      'session:closed',
    ],
    () => {
      void loadDecoys(true);
    },
    () => {
      void loadDecoys(true);
    }
  );

  const summary: DecoySummaryCounts = useMemo(() => {
    return decoys.reduce(
      (acc, item) => {
        acc.total += 1;
        if (item.status === 'Online') acc.online += 1;
        if (item.status === 'Not Configured') acc.unconfigured += 1;
        return acc;
      },
      { total: 0, online: 0, unconfigured: 0 }
    );
  }, [decoys]);

  const refresh = useCallback(() => {
    void loadDecoys(true);
  }, [loadDecoys]);

  const createDecoy = useCallback(
    async (input: {
      decoyId: string;
      name: string;
      serviceType: 'ssh' | 'http' | 'database';
      port: number;
    }) => {
      await apiClient.post('/decoys', input);
      await loadDecoys(true);
    },
    [loadDecoys]
  );

  return {
    decoys,
    summary,
    loading,
    refreshing,
    error,
    refresh,
    createDecoy,
  };
}
