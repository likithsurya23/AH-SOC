import React from 'react';
import {
  RefreshControl,
  SectionList,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { LoadingIndicator } from '@/components/feedback/LoadingIndicator';
import { colors } from '@/theme';
import { AuditLogCard } from '../components/AuditLogCard';
import { AuditLogFilters } from '../components/AuditLogFilters';
import { AuditLogsHeader } from '../components/AuditLogsHeader';
import { useAuditLogs } from '../hooks/useAuditLogs';

export function AuditLogsScreen() {
  const insets = useSafeAreaInsets();
  const {
    sections,
    hasMore,
    searchQuery,
    categoryFilter,
    dateRange,
    outcomeFilter,
    expandedId,
    loading,
    refreshing,
    error,
    setSearchQuery,
    setCategoryFilter,
    setDateRange,
    setOutcomeFilter,
    loadMore,
    toggleExpanded,
    refresh,
  } = useAuditLogs();

  return (
    <View
      className="flex-1"
      style={{ backgroundColor: colors.background.primary }}
    >
      <StatusBar style="light" />
      <AuditLogsHeader />

      <View className="flex-1 px-5 pt-4">
        <AuditLogFilters
          searchQuery={searchQuery}
          categoryFilter={categoryFilter}
          dateRange={dateRange}
          outcomeFilter={outcomeFilter}
          onChangeSearch={setSearchQuery}
          onChangeCategory={setCategoryFilter}
          onChangeDateRange={setDateRange}
          onChangeOutcome={setOutcomeFilter}
        />

        {loading && sections.length === 0 ? (
          <LoadingIndicator message="Loading audit logs..." />
        ) : error && sections.length === 0 ? (
          <ErrorState message={error} onRetry={refresh} />
        ) : (
          <SectionList
            sections={sections}
            keyExtractor={(item) => item.id}
            showsVerticalScrollIndicator={false}
            stickySectionHeadersEnabled={false}
            contentContainerStyle={{
              paddingTop: 12,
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
            renderSectionHeader={({ section: { title } }) => (
              <Text
                className="mb-2 mt-2 text-xs font-bold uppercase tracking-wider"
                style={{ color: colors.text.muted }}
              >
                {title}
              </Text>
            )}
            renderItem={({ item }) => (
              <AuditLogCard
                record={item}
                expanded={expandedId === item.id}
                onToggle={() => toggleExpanded(item.id)}
              />
            )}
            ListEmptyComponent={
              <View className="mt-4 rounded-2xl border border-[#E8EAED] bg-white">
                <EmptyState
                  icon="document-text-outline"
                  title="No matching audit records"
                  description="Adjust your search query or filters to view audit activity."
                />
              </View>
            }
            ListFooterComponent={
              <View className="mt-2 items-center">
                {hasMore ? (
                  <TouchableOpacity
                    onPress={loadMore}
                    className="mb-3 rounded-xl border bg-white px-5 py-2.5"
                    style={{ borderColor: colors.border.light }}
                    accessibilityRole="button"
                  >
                    <Text
                      className="text-xs font-bold"
                      style={{ color: colors.brand.primary }}
                    >
                      Load more records
                    </Text>
                  </TouchableOpacity>
                ) : null}

                <Text
                  className="text-center text-[11px] font-medium"
                  style={{ color: colors.text.muted }}
                >
                  READ-ONLY AUDIT LOGS · APPEND-ONLY BACKEND TRAIL
                </Text>
              </View>
            }
          />
        )}
      </View>
    </View>
  );
}
