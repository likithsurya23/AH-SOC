import { useCallback, useEffect, useState } from 'react';
import { getApiErrorMessage } from '@/services/api/api-error';
import { useSocketSync } from '@/services/socket/SocketProvider';
import {
  fetchIndicatorDetailsFromServer,
  getIndicatorById,
  subscribeThreats,
  updateIndicatorReview,
} from '../store/threats.store';
import type { ReviewStatus, ThreatIndicator } from '../types/threat.types';

export function useIndicatorDetails(indicatorId: string) {
  const [indicator, setIndicator] = useState<ThreatIndicator | undefined>(() =>
    getIndicatorById(indicatorId)
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    void fetchIndicatorDetailsFromServer(indicatorId)
      .then((loaded) => {
        if (active) {
          setIndicator(loaded);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(getApiErrorMessage(err));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const unsub = subscribeThreats(() => {
      const next = getIndicatorById(indicatorId);
      if (next) setIndicator(next);
    });

    return () => {
      active = false;
      unsub();
    };
  }, [indicatorId]);

  useSocketSync(
    ['indicator:updated'],
    (payload) => {
      const data = payload as { indicatorId?: string } | undefined;
      if (!data?.indicatorId || data.indicatorId === indicatorId) {
        void fetchIndicatorDetailsFromServer(indicatorId).catch(() => {});
      }
    },
    () => {
      void fetchIndicatorDetailsFromServer(indicatorId).catch(() => {});
    }
  );

  const submitReview = useCallback(
    async (status: ReviewStatus, notes: string) => {
      await updateIndicatorReview(indicatorId, status, notes);
    },
    [indicatorId]
  );

  return {
    indicator,
    loading,
    error,
    submitReview,
  };
}
