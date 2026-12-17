import React from 'react';
import { FlatList, RefreshControl, Text, View } from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { LoadingIndicator } from '@/components/feedback/LoadingIndicator';
import { colors } from '@/theme';
import { DecoyCard } from '../components/DecoyCard';
import { DecoysHeader } from '../components/DecoysHeader';
import { DecoySummaryCard } from '../components/DecoySummaryCard';
import { useDecoys } from '../hooks/useDecoys';

export function DecoysScreen() {
  const insets = useSafeAreaInsets();
  const { decoys, summary, loading, refreshing, error, refresh } = useDecoys();

  return (
    <View
      className="flex-1"
      style={{ backgroundColor: colors.background.primary }}
    >
      <StatusBar style="light" />
      <DecoysHeader title="Decoy Management" />

      {loading && decoys.length === 0 ? (
        <LoadingIndicator message="Loading decoy services..." />
      ) : error && decoys.length === 0 ? (
        <View className="px-5 py-6">
          <ErrorState message={error} onRetry={refresh} />
        </View>
      ) : (
        <View className="flex-1 px-5 pt-4">
          <DecoySummaryCard summary={summary} />

          <FlatList
            data={decoys}
            keyExtractor={(item) => item.id}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{
              paddingTop: 14,
              paddingBottom: Math.max(insets.bottom, 16) + 20,
              flexGrow: 1,
            }}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={refresh}
                tintColor={colors.brand.primary}
                colors={[colors.brand.primary]}
              />
            }
            renderItem={({ item }) => (
              <DecoyCard
                decoy={item}
                onPress={() => {
                  console.log('[Decoys] Decoy card pressed:', item.id);
                  router.push(`/(protected)/decoys/${item.id}`);
                }}
              />
            )}
            ListEmptyComponent={
              <View className="rounded-2xl border border-[#E8EAED] bg-white">
                <EmptyState
                  icon="server-outline"
                  title="No decoy services configured"
                  description="Configured honeypot services will appear here."
                />
              </View>
            }
            ListFooterComponent={
              <Text
                className="mt-2 text-center text-[11px] font-medium"
                style={{ color: colors.text.muted }}
              >
                LIVE DECOY REGISTRY · SYNCED WITH BACKEND HEARTBEATS
              </Text>
            }
          />
        </View>
      )}
    </View>
  );
}
