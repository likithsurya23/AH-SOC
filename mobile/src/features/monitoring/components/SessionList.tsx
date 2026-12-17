import React from 'react';
import { FlatList, RefreshControl, Text, View } from 'react-native';
import { router } from 'expo-router';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { LoadingIndicator } from '@/components/feedback/LoadingIndicator';
import { colors } from '@/theme';
import type { HoneypotSession } from '../types/monitoring.types';
import { SessionCard } from './SessionCard';

interface SessionListProps {
  sessions: HoneypotSession[];
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  onRefresh: () => void;
}

export function SessionList({
  sessions,
  loading,
  refreshing,
  error,
  onRefresh,
}: SessionListProps) {
  if (loading && sessions.length === 0) {
    return <LoadingIndicator message="Loading honeypot sessions..." />;
  }

  if (error && sessions.length === 0) {
    return <ErrorState message={error} onRetry={onRefresh} />;
  }

  return (
    <FlatList
      data={sessions}
      keyExtractor={(item) => item.id}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{
        paddingTop: 14,
        paddingBottom: 24,
        flexGrow: 1,
      }}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          tintColor={colors.brand.primary}
          colors={[colors.brand.primary]}
        />
      }
      renderItem={({ item }) => (
        <SessionCard
          session={item}
          onPress={() => {
            console.log('[Monitor] Session card pressed:', item.id, item.service);
            router.push(`/(protected)/sessions/${item.id}`);
          }}
        />
      )}
      ListEmptyComponent={
        <View className="rounded-2xl border border-[#E8EAED] bg-white">
          <EmptyState
            icon="pulse-outline"
            title="No matching sessions"
            description="Adjust your search query or filters to view sessions."
          />
        </View>
      }
      ListFooterComponent={
        <Text
          className="mt-2 text-center text-[11px] font-medium"
          style={{ color: colors.text.muted }}
        >
          LIVE SESSION TELEMETRY · REAL-TIME SOCKET.IO & REST API
        </Text>
      }
    />
  );
}
