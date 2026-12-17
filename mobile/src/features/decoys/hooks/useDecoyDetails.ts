import { useCallback, useEffect, useState } from 'react';
import apiClient from '@/services/api/client';
import { getApiErrorMessage } from '@/services/api/api-error';
import { useSocketSync } from '@/services/socket/SocketProvider';
import type { DecoyItem } from '../types/decoy.types';
import { mapBackendDecoy, type BackendDecoy } from './useDecoys';

export function useDecoyDetails(decoyId: string) {
  const [decoy, setDecoy] = useState<DecoyItem | undefined>(undefined);
  const [loading, setLoading] = useState(true);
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
    ['decoy:heartbeat', 'decoy:updated', 'session:created', 'session:closed'],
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

  return {
    decoy,
    loading,
    error,
    reload,
  };
}
