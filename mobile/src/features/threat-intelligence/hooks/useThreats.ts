import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getApiErrorMessage } from '@/services/api/api-error';
import { useSocketSync } from '@/services/socket/SocketProvider';
import {
  fetchIndicatorsFromServer,
  getIndicatorsSnapshot,
  subscribeThreats,
} from '../store/threats.store';
import type {
  IOCTypeFilter,
  ReviewStatusFilter,
  ReviewSummaryCounts,
  ThreatIndicator,
} from '../types/threat.types';

export function useThreats() {
  const [indicators, setIndicators] = useState<ThreatIndicator[]>(() =>
    getIndicatorsSnapshot()
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<ReviewStatusFilter>('All');
  const [typeFilter, setTypeFilter] = useState<IOCTypeFilter>('All');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return subscribeThreats(() => {
      setIndicators(getIndicatorsSnapshot());
    });
  }, []);

  const load = useCallback(async (isRefresh = false) => {
    try {
      setError(null);
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      await fetchIndicatorsFromServer();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  const scheduleRefresh = useCallback(() => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      void load(true);
    }, 500);
  }, [load]);

  useSocketSync(
    ['indicator:updated'],
    scheduleRefresh,
    () => void load(true)
  );

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, []);

  const refresh = useCallback(() => {
    void load(true);
  }, [load]);

  const summary: ReviewSummaryCounts = useMemo(() => {
    return indicators.reduce(
      (acc, item) => {
        if (item.reviewStatus === 'Pending') acc.pending += 1;
        else if (item.reviewStatus === 'Approved') acc.approved += 1;
        else acc.rejected += 1;
        return acc;
      },
      { pending: 0, approved: 0, rejected: 0 }
    );
  }, [indicators]);

  const filteredIndicators = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return indicators.filter((item) => {
      if (statusFilter !== 'All' && item.reviewStatus !== statusFilter) {
        return false;
      }
      if (typeFilter !== 'All' && item.type !== typeFilter) {
        return false;
      }
      if (q) {
        const matchesValue = item.value.toLowerCase().includes(q);
        const matchesId = item.id.toLowerCase().includes(q);
        if (!matchesValue && !matchesId) {
          return false;
        }
      }
      return true;
    });
  }, [indicators, searchQuery, statusFilter, typeFilter]);

  return {
    indicators: filteredIndicators,
    summary,
    searchQuery,
    statusFilter,
    typeFilter,
    loading,
    refreshing,
    error,
    setSearchQuery,
    setStatusFilter,
    setTypeFilter,
    refresh,
  };
}
