import React from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme';
import type {
  HistoryStatusFilter,
  MonitorTab,
  ServiceFilter,
} from '../types/monitoring.types';

const SERVICE_FILTERS: ServiceFilter[] = ['All', 'SSH', 'HTTP', 'Database'];
const HISTORY_STATUS_FILTERS: HistoryStatusFilter[] = [
  'All',
  'Completed',
  'Active',
];

interface SessionFiltersProps {
  tab: MonitorTab;
  searchQuery: string;
  serviceFilter: ServiceFilter;
  historyStatusFilter: HistoryStatusFilter;
  onChangeTab: (tab: MonitorTab) => void;
  onChangeSearch: (query: string) => void;
  onChangeService: (service: ServiceFilter) => void;
  onChangeHistoryStatus: (status: HistoryStatusFilter) => void;
}

export function SessionFilters({
  tab,
  searchQuery,
  serviceFilter,
  historyStatusFilter,
  onChangeTab,
  onChangeSearch,
  onChangeService,
  onChangeHistoryStatus,
}: SessionFiltersProps) {
  return (
    <View className="mt-3">
      {/* Tabs */}
      <View
        className="flex-row rounded-xl border p-1"
        style={{
          backgroundColor: colors.background.surface,
          borderColor: colors.border.light,
        }}
      >
        <TouchableOpacity
          onPress={() => {
            console.log('[Monitor] Tab pressed: live');
            onChangeTab('live');
          }}
          className="flex-1 items-center rounded-lg py-2"
          style={{
            backgroundColor:
              tab === 'live' ? colors.brand.primary : 'transparent',
          }}
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === 'live' }}
        >
          <Text
            className="text-xs font-bold"
            style={{
              color:
                tab === 'live' ? colors.text.inverse : colors.text.secondary,
            }}
          >
            Live Sessions
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => {
            console.log('[Monitor] Tab pressed: history');
            onChangeTab('history');
          }}
          className="flex-1 items-center rounded-lg py-2"
          style={{
            backgroundColor:
              tab === 'history' ? colors.brand.primary : 'transparent',
          }}
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === 'history' }}
        >
          <Text
            className="text-xs font-bold"
            style={{
              color:
                tab === 'history' ? colors.text.inverse : colors.text.secondary,
            }}
          >
            Session History
          </Text>
        </TouchableOpacity>
      </View>

      {/* Search Input */}
      <View
        className="mt-3 h-12 flex-row items-center rounded-xl border bg-white px-3.5"
        style={{ borderColor: colors.border.light }}
      >
        <Ionicons name="search-outline" size={18} color={colors.text.muted} />
        <TextInput
          value={searchQuery}
          onChangeText={onChangeSearch}
          placeholder="Search by source IP or session ID..."
          placeholderTextColor={colors.text.muted}
          autoCapitalize="none"
          autoCorrect={false}
          className="ml-2.5 flex-1 text-sm"
          style={{ color: colors.text.primary }}
        />
        {searchQuery ? (
          <TouchableOpacity
            onPress={() => {
              console.log('[Monitor] Clear search pressed');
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

      {/* Service Filters */}
      <View className="mt-3 flex-row gap-2">
        {SERVICE_FILTERS.map((service) => {
          const selected = serviceFilter === service;
          return (
            <TouchableOpacity
              key={service}
              onPress={() => {
                console.log('[Monitor] Service filter pressed:', service);
                onChangeService(service);
              }}
              className="rounded-full border px-3.5 py-1.5"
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
                className="text-xs font-semibold"
                style={{
                  color: selected ? colors.brand.primary : colors.text.muted,
                }}
              >
                {service}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* History Status Filter */}
      {tab === 'history' ? (
        <View className="mt-2.5 flex-row items-center gap-2">
          <Text
            className="text-[11px] font-semibold"
            style={{ color: colors.text.muted }}
          >
            Status:
          </Text>
          {HISTORY_STATUS_FILTERS.map((status) => {
            const selected = historyStatusFilter === status;
            return (
              <TouchableOpacity
                key={status}
                onPress={() => {
                  console.log('[Monitor] History status filter pressed:', status);
                  onChangeHistoryStatus(status);
                }}
                className="rounded-full border px-3 py-1"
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
                  {status}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}
