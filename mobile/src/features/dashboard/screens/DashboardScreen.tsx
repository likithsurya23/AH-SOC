import React from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { ErrorState } from '@/components/feedback/ErrorState';
import { LoadingIndicator } from '@/components/feedback/LoadingIndicator';
import { useAuth } from '@/features/auth';
import { useUnreadNotificationCount } from '@/features/notifications';
import { colors } from '@/theme';
import { ActivityChart } from '../components/ActivityChart';
import { AIPerformanceCard } from '../components/AIPerformanceCard';
import { DashboardHeader } from '../components/DashboardHeader';
import { DecoyStatusList } from '../components/DecoyStatusList';
import { NetworkStatusCard } from '../components/NetworkStatusCard';
import { RecentActivity } from '../components/RecentActivity';
import { SecurityOverview } from '../components/SecurityOverview';
import { ThreatOverview } from '../components/ThreatOverview';
import { useDashboard } from '../hooks/useDashboard';

export function DashboardScreen() {
  const { user } = useAuth();
  const unreadCount = useUnreadNotificationCount();
  const {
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
    refresh,
    retryChart,
    setTimeRange,
    setServiceFilter,
  } = useDashboard();

  return (
    <View
      className="flex-1"
      style={{ backgroundColor: colors.background.primary }}
    >
      <StatusBar style="light" />

      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={colors.brand.primary}
            colors={[colors.brand.primary]}
          />
        }
      >
        <DashboardHeader
          userName={user?.name}
          unreadNotifications={unreadCount}
        />

        {loading && !overview ? (
          <LoadingIndicator message="Loading security operations overview..." />
        ) : error && !overview ? (
          <View className="px-5 py-6">
            <ErrorState message={error} onRetry={refresh} />
          </View>
        ) : overview ? (
          <View className="-mt-5 px-5 pb-8">
            {error || socketState === 'offline' || overview.networkHealth.isStale ? (
              <View
                className="mb-3 rounded-xl border px-3.5 py-2.5"
                style={{
                  backgroundColor: '#FFFBEB',
                  borderColor: '#FDE68A',
                }}
              >
                <Text className="text-xs font-medium" style={{ color: '#92400E' }}>
                  {error
                    ? `Showing last synced data · ${error}`
                    : socketState === 'offline'
                      ? 'Real-time stream disconnected · Pull down to refresh'
                      : 'One or more online decoys have stale heartbeat data'}
                </Text>
              </View>
            ) : null}

            <NetworkStatusCard health={overview.networkHealth} />
            <SecurityOverview stats={overview.metrics} />

            <ActivityChart
              activity={activity}
              timeRange={timeRange}
              serviceFilter={serviceFilter}
              loading={chartLoading}
              error={chartError}
              onChangeTimeRange={setTimeRange}
              onChangeServiceFilter={setServiceFilter}
              onRetry={retryChart}
            />

            <DecoyStatusList decoys={overview.decoys} />
            <AIPerformanceCard summary={overview.aiSummary} />
            <ThreatOverview summary={overview.threatSummary} />
            <RecentActivity items={overview.recentActivity} />

            <Text
              className="mt-6 text-center text-[11px] font-medium"
              style={{ color: colors.text.muted }}
            >
              {socketState === 'connected'
                ? 'LIVE TELEMETRY · REAL-TIME SYNC ACTIVE'
                : socketState === 'reconnecting'
                  ? 'LIVE TELEMETRY · RECONNECTING...'
                  : 'LIVE TELEMETRY · OFFLINE'}
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}
