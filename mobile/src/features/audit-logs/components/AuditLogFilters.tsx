import React from 'react';
import { ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme';
import type {
  AuditCategoryFilter,
  AuditDateRange,
  AuditOutcomeFilter,
} from '../types/audit.types';

const CATEGORIES: AuditCategoryFilter[] = [
  'All',
  'Authentication',
  'Decoys',
  'Configuration',
  'IOC Review',
];
const DATE_RANGES: AuditDateRange[] = ['All', 'Today', '7D', '30D'];
const OUTCOMES: AuditOutcomeFilter[] = ['All', 'Success', 'Failure'];

interface AuditLogFiltersProps {
  searchQuery: string;
  categoryFilter: AuditCategoryFilter;
  dateRange: AuditDateRange;
  outcomeFilter: AuditOutcomeFilter;
  onChangeSearch: (value: string) => void;
  onChangeCategory: (category: AuditCategoryFilter) => void;
  onChangeDateRange: (range: AuditDateRange) => void;
  onChangeOutcome: (outcome: AuditOutcomeFilter) => void;
}

export function AuditLogFilters({
  searchQuery,
  categoryFilter,
  dateRange,
  outcomeFilter,
  onChangeSearch,
  onChangeCategory,
  onChangeDateRange,
  onChangeOutcome,
}: AuditLogFiltersProps) {
  return (
    <View>
      {/* Search Input */}
      <View
        className="h-12 flex-row items-center rounded-xl border bg-white px-3.5"
        style={{ borderColor: colors.border.light }}
      >
        <Ionicons name="search-outline" size={18} color={colors.text.muted} />
        <TextInput
          value={searchQuery}
          onChangeText={onChangeSearch}
          placeholder="Search by action, audit ID, or resource..."
          placeholderTextColor={colors.text.muted}
          autoCapitalize="none"
          autoCorrect={false}
          className="ml-2.5 flex-1 text-sm"
          style={{ color: colors.text.primary }}
        />
        {searchQuery ? (
          <TouchableOpacity
            onPress={() => {
              console.log('[AuditLogs] Clear search pressed');
              onChangeSearch('');
            }}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
          >
            <Ionicons name="close-circle" size={18} color={colors.text.muted} />
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Category Chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="mt-3"
        contentContainerStyle={{ gap: 8 }}
      >
        {CATEGORIES.map((category) => {
          const selected = categoryFilter === category;
          return (
            <TouchableOpacity
              key={category}
              onPress={() => {
                console.log('[AuditLogs] Category filter pressed:', category);
                onChangeCategory(category);
              }}
              className="rounded-full border px-3 py-1.5"
              style={{
                borderColor: selected
                  ? colors.brand.primary
                  : colors.border.light,
                backgroundColor: selected
                  ? colors.brand.primary
                  : colors.background.surface,
              }}
              accessibilityRole="button"
            >
              <Text
                className="text-xs font-semibold"
                style={{
                  color: selected
                    ? colors.text.inverse
                    : colors.text.secondary,
                }}
              >
                {category}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Date Range & Outcome Filters */}
      <View className="mt-2.5 flex-row items-center justify-between">
        <View className="flex-row items-center gap-1.5">
          {DATE_RANGES.map((range) => {
            const selected = dateRange === range;
            return (
              <TouchableOpacity
                key={range}
                onPress={() => {
                  console.log('[AuditLogs] Date range pressed:', range);
                  onChangeDateRange(range);
                }}
                className="rounded-full border px-2.5 py-1"
                style={{
                  borderColor: selected
                    ? colors.brand.primary
                    : colors.border.light,
                  backgroundColor: selected
                    ? '#FEF2F2'
                    : colors.background.surface,
                }}
                accessibilityRole="button"
              >
                <Text
                  className="text-[11px] font-semibold"
                  style={{
                    color: selected ? colors.brand.primary : colors.text.muted,
                  }}
                >
                  {range}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View className="flex-row items-center gap-1.5">
          {OUTCOMES.map((outcome) => {
            const selected = outcomeFilter === outcome;
            return (
              <TouchableOpacity
                key={outcome}
                onPress={() => {
                  console.log('[AuditLogs] Outcome filter pressed:', outcome);
                  onChangeOutcome(outcome);
                }}
                className="rounded-full border px-2.5 py-1"
                style={{
                  borderColor: selected
                    ? colors.text.primary
                    : colors.border.light,
                  backgroundColor: selected
                    ? colors.text.primary
                    : colors.background.surface,
                }}
                accessibilityRole="button"
              >
                <Text
                  className="text-[11px] font-semibold"
                  style={{
                    color: selected
                      ? colors.text.inverse
                      : colors.text.secondary,
                  }}
                >
                  {outcome}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </View>
  );
}
