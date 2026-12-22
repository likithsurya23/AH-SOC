import { useCallback, useEffect, useState } from 'react';
import apiClient from '@/services/api/client';
import { getApiErrorMessage } from '@/services/api/api-error';
import { useSocketSync } from '@/services/socket/SocketProvider';
import type { DecoyItem } from '../types/decoy.types';
import { mapBackendDecoy, type BackendDecoy } from './useDecoys';

export function useDecoyDetails(decoyId: string) {
  const [decoy, setDecoy] = useState<DecoyItem | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setError(null);
      setLoading(true);
      const { data } = await apiClient.get<{ decoy: BackendDecoy }>(
        `/decoys/${encodeURIComponent(decoyId)}`
      );
      setDecoy(mapBackendDecoy(data.decoy));
    } catch (err) {
      setDecoy(undefined);
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [decoyId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useSocketSync(
    [
      'decoy:heartbeat',
      'decoy:updated',
      'server:heartbeat',
      'session:created',
      'session:closed',
    ],
    (payload) => {
      const data = payload as { decoyId?: string } | undefined;
      if (!data?.decoyId || data.decoyId === decoyId) {
        void reload();
      }
    },
    () => {
      void reload();
    }
  );

  const executeLifecycle = useCallback(
    async (action: 'start' | 'stop' | 'restart') => {
      try {
        setActionLoading(true);
        const { data } = await apiClient.post<{ decoy?: BackendDecoy }>(
          `/decoys/${encodeURIComponent(decoyId)}/${action}`
        );
        if (data?.decoy) {
          setDecoy(mapBackendDecoy(data.decoy));
        } else {
          await reload();
        }
      } finally {
        setActionLoading(false);
      }
    },
    [decoyId, reload]
  );

  const deleteDecoy = useCallback(async () => {
    try {
      setActionLoading(true);
      await apiClient.delete(`/decoys/${encodeURIComponent(decoyId)}`);
    } finally {
      setActionLoading(false);
    }
  }, [decoyId]);

  return {
    decoy,
    loading,
    actionLoading,
    error,
    reload,
    executeLifecycle,
    deleteDecoy,
  };
}
