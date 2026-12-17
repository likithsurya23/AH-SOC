import React from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme';
import type {
  IOCTypeFilter,
  ReviewStatusFilter,
} from '../types/threat.types';

const STATUS_FILTERS: ReviewStatusFilter[] = [
  'All',
  'Pending',
  'Approved',
  'Rejected',
];
const TYPE_FILTERS: IOCTypeFilter[] = ['All', 'IP', 'Domain', 'URL', 'Hash'];

interface IndicatorFiltersProps {
  searchQuery: string;
  statusFilter: ReviewStatusFilter;
  typeFilter: IOCTypeFilter;
  onChangeSearch: (value: string) => void;
  onChangeStatus: (status: ReviewStatusFilter) => void;
  onChangeType: (type: IOCTypeFilter) => void;
}

export function IndicatorFilters({
  searchQuery,
  statusFilter,
  typeFilter,
  onChangeSearch,
  onChangeStatus,
  onChangeType,
}: IndicatorFiltersProps) {
  return (
    <View className="mt-3">
      {/* Search Input */}
      <View
        className="h-12 flex-row items-center rounded-xl border bg-white px-3.5"
        style={{ borderColor: colors.border.light }}
      >
        <Ionicons name="search-outline" size={18} color={colors.text.muted} />
        <TextInput
          value={searchQuery}
          onChangeText={onChangeSearch}
          placeholder="Search by indicator value or ID..."
          placeholderTextColor={colors.text.muted}
          autoCapitalize="none"
          autoCorrect={false}
          className="ml-2.5 flex-1 text-sm"
          style={{ color: colors.text.primary }}
        />
        {searchQuery ? (
          <TouchableOpacity
            onPress={() => {
              console.log('[Threats] Clear search pressed');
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

      {/* Review Status Filters */}
      <View className="mt-3 flex-row flex-wrap gap-2">
        {STATUS_FILTERS.map((status) => {
          const selected = statusFilter === status;
          return (
            <TouchableOpacity
              key={status}
              onPress={() => {
                console.log('[Threats] Review status filter pressed:', status);
                onChangeStatus(status);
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
                {status}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* IOC Type Filters */}
      <View className="mt-2.5 flex-row flex-wrap items-center gap-1.5">
        <Text
          className="mr-1 text-[11px] font-semibold"
          style={{ color: colors.text.muted }}
        >
          Type:
        </Text>
        {TYPE_FILTERS.map((type) => {
          const selected = typeFilter === type;
          return (
            <TouchableOpacity
              key={type}
              onPress={() => {
                console.log('[Threats] IOC type filter pressed:', type);
                onChangeType(type);
              }}
              className="rounded-full border px-3 py-1"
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
                {type}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}
