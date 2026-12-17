import React from 'react';
import { FlatList, RefreshControl, Text, View } from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { LoadingIndicator } from '@/components/feedback/LoadingIndicator';
import { colors } from '@/theme';
import { IndicatorCard } from '../components/IndicatorCard';
import { IndicatorFilters } from '../components/IndicatorFilters';
import { ReviewSummaryCard } from '../components/ReviewSummaryCard';
import { ThreatsHeader } from '../components/ThreatsHeader';
import { useThreats } from '../hooks/useThreats';

export function ThreatsScreen() {
  const {
    indicators,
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
  } = useThreats();

  return (
    <View
      className="flex-1"
      style={{ backgroundColor: colors.background.primary }}
    >
      <StatusBar style="light" />
      <ThreatsHeader />

      <View className="flex-1 px-5 pt-4">
        <ReviewSummaryCard summary={summary} />

        <IndicatorFilters
          searchQuery={searchQuery}
          statusFilter={statusFilter}
          typeFilter={typeFilter}
          onChangeSearch={setSearchQuery}
          onChangeStatus={setStatusFilter}
          onChangeType={setTypeFilter}
        />

        {loading && indicators.length === 0 ? (
          <LoadingIndicator message="Loading candidate indicators..." />
        ) : error && indicators.length === 0 ? (
          <ErrorState message={error} onRetry={refresh} />
        ) : (
          <FlatList
            data={indicators}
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
                onRefresh={refresh}
                tintColor={colors.brand.primary}
                colors={[colors.brand.primary]}
              />
            }
            renderItem={({ item }) => (
              <IndicatorCard
                indicator={item}
                onPress={() => {
                  console.log('[Threats] Indicator card pressed:', item.id, item.value);
                  router.push(`/(protected)/threats/${item.id}`);
                }}
              />
            )}
            ListEmptyComponent={
              <View className="rounded-2xl border border-[#E8EAED] bg-white">
                <EmptyState
                  icon="shield-outline"
                  title="No matching indicators"
                  description="Adjust your search query or filters to view candidate IOCs."
                />
              </View>
            }
            ListFooterComponent={
              <Text
                className="mt-2 text-center text-[11px] font-medium"
                style={{ color: colors.text.muted }}
              >
                LIVE THREAT INTELLIGENCE · CANDIDATE INDICATORS REQUIRE ADMIN REVIEW
              </Text>
            }
          />
        )}
      </View>
    </View>
  );
}
