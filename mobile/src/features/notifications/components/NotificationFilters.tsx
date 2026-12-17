import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { colors } from '@/theme';
import type { NotificationFilter } from '../types/notification.types';

interface NotificationFiltersProps {
  filter: NotificationFilter;
  unreadCount: number;
  onChangeFilter: (filter: NotificationFilter) => void;
}

export function NotificationFilters({
  filter,
  unreadCount,
  onChangeFilter,
}: NotificationFiltersProps) {
  return (
    <View
      className="flex-row rounded-xl border p-1"
      style={{
        backgroundColor: colors.background.surface,
        borderColor: colors.border.light,
      }}
    >
      <TouchableOpacity
        onPress={() => {
          console.log('[Notifications] Filter pressed: all');
          onChangeFilter('all');
        }}
        className="flex-1 items-center rounded-lg py-2"
        style={{
          backgroundColor:
            filter === 'all' ? colors.brand.primary : 'transparent',
        }}
        accessibilityRole="tab"
        accessibilityState={{ selected: filter === 'all' }}
      >
        <Text
          className="text-xs font-bold"
          style={{
            color:
              filter === 'all' ? colors.text.inverse : colors.text.secondary,
          }}
        >
          All
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        onPress={() => {
          console.log('[Notifications] Filter pressed: unread');
          onChangeFilter('unread');
        }}
        className="flex-1 items-center rounded-lg py-2"
        style={{
          backgroundColor:
            filter === 'unread' ? colors.brand.primary : 'transparent',
        }}
        accessibilityRole="tab"
        accessibilityState={{ selected: filter === 'unread' }}
      >
        <Text
          className="text-xs font-bold"
          style={{
            color:
              filter === 'unread'
                ? colors.text.inverse
                : colors.text.secondary,
          }}
        >
          Unread ({unreadCount})
        </Text>
      </TouchableOpacity>
    </View>
  );
}
