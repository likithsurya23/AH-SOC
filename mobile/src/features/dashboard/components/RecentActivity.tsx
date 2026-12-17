import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { EmptyState } from '@/components/feedback/EmptyState';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';
import type { ActivityFeedItem } from '../types/dashboard.types';

interface RecentActivityProps {
  items: ActivityFeedItem[];
}

export function RecentActivity({ items }: RecentActivityProps) {
  return (
    <View className="mt-5">
      <View className="mb-3 flex-row items-center justify-between">
        <Text
          className="text-base font-bold"
          style={{ color: colors.text.primary }}
        >
          Recent Activity
        </Text>
        <TouchableOpacity
          onPress={() => {
            console.log('[Dashboard] All events pressed -> Monitor');
            router.push('/(protected)/(tabs)/monitor');
          }}
          accessibilityRole="button"
        >
          <Text
            className="text-xs font-semibold"
            style={{ color: colors.brand.primary }}
          >
            All events →
          </Text>
        </TouchableOpacity>
      </View>

      <Card
        className="p-2"
        style={{
          borderColor: colors.border.light,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.04,
          shadowRadius: 8,
          elevation: 2,
        }}
      >
        {items.length === 0 ? (
          <EmptyState
            title="No recent activity"
            description="Telemetry events will appear here."
          />
        ) : (
          items.map((item, index) => {
            const isLast = index === items.length - 1;
            return (
              <TouchableOpacity
                key={item.id}
                activeOpacity={0.75}
                onPress={() => {
                  console.log('[Dashboard] Recent activity pressed:', item.id, '->', item.route);
                  router.push(item.route);
                }}
                className={`flex-row items-start p-3 ${
                  isLast ? '' : 'border-b'
                }`}
                style={
                  isLast ? undefined : { borderBottomColor: colors.border.light }
                }
                accessibilityRole="button"
              >
                <View
                  className="mr-3 mt-0.5 h-9 w-9 items-center justify-center rounded-xl"
                  style={{ backgroundColor: item.bgColor }}
                >
                  <Ionicons name={item.icon} size={18} color={item.iconColor} />
                </View>

                <View className="flex-1 pr-2">
                  <View className="flex-row items-center justify-between">
                    <Text
                      className="flex-1 text-xs font-bold"
                      style={{ color: colors.text.primary }}
                      numberOfLines={1}
                    >
                      {item.title}
                    </Text>
                    <Text
                      className="ml-2 text-[11px]"
                      style={{ color: colors.text.muted }}
                    >
                      {item.timestamp}
                    </Text>
                  </View>

                  <Text
                    className="mt-1 text-xs"
                    style={{ color: colors.text.muted }}
                    numberOfLines={2}
                  >
                    {item.description}
                  </Text>
                </View>

                <Ionicons
                  name="chevron-forward"
                  size={15}
                  color={colors.text.disabled}
                  style={{ marginTop: 10 }}
                />
              </TouchableOpacity>
            );
          })
        )}
      </Card>
    </View>
  );
}
