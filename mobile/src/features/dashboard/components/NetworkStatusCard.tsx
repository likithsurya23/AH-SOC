import React from 'react';
import { Alert, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';
import type {
  NetworkHealth,
  NetworkHealthStatus,
} from '../types/dashboard.types';

const STATUS_META: Record<
  NetworkHealthStatus,
  { label: string; variant: BadgeVariant; dotColor: string }
> = {
  operational: {
    label: 'Operational',
    variant: 'success',
    dotColor: colors.status.success,
  },
  degraded: {
    label: 'Degraded',
    variant: 'warning',
    dotColor: colors.status.warning,
  },
  offline: {
    label: 'Offline',
    variant: 'critical',
    dotColor: colors.status.error,
  },
  connecting: {
    label: 'Connecting',
    variant: 'info',
    dotColor: colors.status.info,
  },
  unknown: {
    label: 'Unknown',
    variant: 'neutral',
    dotColor: colors.text.muted,
  },
};

interface NetworkStatusCardProps {
  health: NetworkHealth;
}

export function NetworkStatusCard({ health }: NetworkStatusCardProps) {
  const meta = STATUS_META[health.status];

  const handlePress = () => {
    console.log('[Dashboard] Network Health card pressed:', health.status);
    Alert.alert(
      'System Health Details',
      `Status: ${meta.label}\nServices: ${health.onlineServices}/${health.configuredServices} online\nLast updated: ${health.lastUpdated}\n\n${health.summary}`
    );
  };

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={handlePress}
      accessibilityRole="button"
    >
      <Card
        className="p-4"
        style={{
          borderColor: colors.border.light,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.06,
          shadowRadius: 12,
          elevation: 3,
        }}
      >
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center">
            <View
              className="mr-2.5 h-3 w-3 rounded-full"
              style={{ backgroundColor: meta.dotColor }}
            />
            <Text
              className="text-base font-bold"
              style={{ color: colors.text.primary }}
            >
              Network Health
            </Text>
          </View>

          <Badge label={meta.label} variant={meta.variant} />
        </View>

        <Text
          className="mt-2 text-xs"
          style={{ color: colors.text.muted }}
        >
          {health.summary}
        </Text>

        <View
          className="mt-3 flex-row items-center justify-between border-t pt-3"
          style={{ borderTopColor: colors.border.light }}
        >
          <View className="flex-row items-center">
            <Ionicons
              name="server-outline"
              size={14}
              color={colors.text.secondary}
            />
            <Text
              className="ml-1.5 text-xs font-semibold"
              style={{ color: colors.text.secondary }}
            >
              {health.onlineServices}/{health.configuredServices} Services Online
            </Text>
          </View>

          <View className="flex-row items-center">
            <Text
              className="text-[11px]"
              style={{ color: colors.text.muted }}
            >
              Updated: {health.lastUpdated}
            </Text>
            <Ionicons
              name="chevron-forward"
              size={14}
              color={colors.text.muted}
              style={{ marginLeft: 4 }}
            />
          </View>
        </View>
      </Card>
    </TouchableOpacity>
  );
}
