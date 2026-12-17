import React from 'react';
import { View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { colors } from '@/theme';
import { ConnectionStatus } from '../components/ConnectionStatus';
import { MonitorHeader } from '../components/MonitorHeader';
import { SessionFilters } from '../components/SessionFilters';
import { SessionList } from '../components/SessionList';
import { useSessions } from '../hooks/useSessions';

export function MonitorScreen() {
  const {
    sessions,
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
  } = useSessions();

  return (
    <View
      className="flex-1"
      style={{ backgroundColor: colors.background.primary }}
    >
      <StatusBar style="light" />
      <MonitorHeader />

      <View className="flex-1 px-5 pt-4">
        <ConnectionStatus state={connectionState} />

        <SessionFilters
          tab={tab}
          searchQuery={searchQuery}
          serviceFilter={serviceFilter}
          historyStatusFilter={historyStatusFilter}
          onChangeTab={setTab}
          onChangeSearch={setSearchQuery}
          onChangeService={setServiceFilter}
          onChangeHistoryStatus={setHistoryStatusFilter}
        />

        <View className="flex-1">
          <SessionList
            sessions={sessions}
            loading={loading}
            refreshing={refreshing}
            error={error}
            onRefresh={refresh}
          />
        </View>
      </View>
    </View>
  );
}
