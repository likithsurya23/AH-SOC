import { useCallback, useEffect, useRef, useState } from 'react';
import { getApiErrorMessage } from '@/services/api/api-error';
import { useSocketSync } from '@/services/socket/SocketProvider';
import { SOCKET_EVENTS } from '@/services/socket/socket.events';
import {
  fetchActivitySeries,
  fetchDashboardOverview,
} from '../services/dashboard.api';
import type {
  ActivitySeriesSummary,
  DashboardOverviewData,
  ServiceFilter,
  TimeRange,
} from '../types/dashboard.types';

export type SocketConnectionState = 'connected' | 'reconnecting' | 'offline';

export function useDashboard() {
  const [overview, setOverview] = useState<DashboardOverviewData | null>(null);
  const [activity, setActivity] = useState<ActivitySeriesSummary | null>(null);
  const [timeRange, setTimeRange] = useState<TimeRange>('24H');
  const [serviceFilter, setServiceFilter] = useState<ServiceFilter>('All');
  const [socketState, setSocketState] =
    useState<SocketConnectionState>('reconnecting');
  const [loading, setLoading] = useState(true);
  const [chartLoading, setChartLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chartError, setChartError] = useState<string | null>(null);

  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadAll = useCallback(
    async (isRefresh = false) => {
      try {
        setError(null);
        setChartError(null);
        if (isRefresh) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }

        const [overviewData, activityData] = await Promise.all([
          fetchDashboardOverview(),
          fetchActivitySeries(timeRange, serviceFilter),
        ]);

        setOverview(overviewData);
        setActivity(activityData);
      } catch (err) {
        setError(getApiErrorMessage(err));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [serviceFilter, timeRange]
  );

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  // Subscribe to real-time Socket.IO updates with debounced refresh
  const scheduleDebouncedRefresh = useCallback(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      void loadAll(true);
    }, 500);
  }, [loadAll]);

  const { isConnected } = useSocketSync(
    [
      SOCKET_EVENTS.SESSION_CREATED,
      SOCKET_EVENTS.EVENT_INGESTED,
      SOCKET_EVENTS.SESSION_CLOSED,
      SOCKET_EVENTS.DECOY_HEARTBEAT,
      SOCKET_EVENTS.DECOY_UPDATED,
      SOCKET_EVENTS.INDICATOR_UPDATED,
      SOCKET_EVENTS.NOTIFICATION_CREATED,
      SOCKET_EVENTS.NOTIFICATION_READ,
      SOCKET_EVENTS.NOTIFICATION_READ_ALL,
      SOCKET_EVENTS.RESPONDER_UPDATED,
      SOCKET_EVENTS.SERVER_HEARTBEAT,
    ],
    scheduleDebouncedRefresh,
    () => void loadAll(true)
  );

  useEffect(() => {
    if (isConnected) {
      setSocketState('connected');
    } else if (error) {
      setSocketState('offline');
    } else {
      setSocketState('reconnecting');
    }
  }, [error, isConnected]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const loadChart = useCallback(
    async (nextRange: TimeRange, nextService: ServiceFilter) => {
      try {
        setChartError(null);
        setChartLoading(true);
        const activityData = await fetchActivitySeries(nextRange, nextService);
        setActivity(activityData);
      } catch (err) {
        setChartError(getApiErrorMessage(err));
      } finally {
        setChartLoading(false);
      }
    },
    []
  );

  const handleTimeRangeChange = useCallback(
    (nextRange: TimeRange) => {
      setTimeRange(nextRange);
      void loadChart(nextRange, serviceFilter);
    },
    [loadChart, serviceFilter]
  );

  const handleServiceFilterChange = useCallback(
    (nextService: ServiceFilter) => {
      setServiceFilter(nextService);
      void loadChart(timeRange, nextService);
    },
    [loadChart, timeRange]
  );

  const refresh = useCallback(() => {
    void loadAll(true);
  }, [loadAll]);

  const retryChart = useCallback(() => {
    void loadChart(timeRange, serviceFilter);
  }, [loadChart, serviceFilter, timeRange]);

  return {
    overview,
    activity,
    timeRange,
    serviceFilter,
    socketState,
    loading,
    chartLoading,
    refreshing,
    error,
    chartError,
    setTimeRange: handleTimeRangeChange,
    setServiceFilter: handleServiceFilterChange,
    refresh,
    retryChart,
  };
}
