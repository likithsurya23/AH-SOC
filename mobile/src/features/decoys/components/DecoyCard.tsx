import React, { type ComponentProps } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';
import type {
  DecoyItem,
  DecoyOperationalStatus,
  DecoyServiceType,
} from '../types/decoy.types';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

const SERVICE_ICONS: Record<DecoyServiceType, IoniconName> = {
  SSH: 'terminal-outline',
  HTTP: 'globe-outline',
  Database: 'server-outline',
};

export const DECOY_STATUS_BADGE: Record<DecoyOperationalStatus, BadgeVariant> =
  {
    Online: 'success',
    Degraded: 'warning',
    Offline: 'critical',
    'Not Configured': 'neutral',
  };

interface DecoyCardProps {
  decoy: DecoyItem;
  onPress: () => void;
}

export function DecoyCard({ decoy, onPress }: DecoyCardProps) {
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      className="mb-3"
      accessibilityRole="button"
    >
      <Card
        className="p-4"
        style={{
          borderColor: colors.border.light,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.04,
          shadowRadius: 8,
          elevation: 2,
        }}
      >
        <View className="flex-row items-center justify-between">
          <View className="flex-1 flex-row items-center pr-2">
            <View
              className="mr-3 h-10 w-10 items-center justify-center rounded-xl"
              style={{ backgroundColor: colors.background.primary }}
            >
              <Ionicons
                name={SERVICE_ICONS[decoy.serviceType]}
                size={20}
                color={colors.brand.primary}
              />
            </View>
            <View className="flex-1">
              <Text
                className="text-sm font-bold"
                style={{ color: colors.text.primary }}
              >
                {decoy.name}
              </Text>
              <Text
                className="mt-0.5 text-xs"
                style={{ color: colors.text.muted }}
              >
                {decoy.id}
              </Text>
            </View>
          </View>

          <View className="flex-row items-center">
            <Badge
              label={decoy.status}
              variant={DECOY_STATUS_BADGE[decoy.status]}
            />
            <Ionicons
              name="chevron-forward"
              size={16}
              color={colors.text.muted}
              style={{ marginLeft: 8 }}
            />
          </View>
        </View>

        <View
          className="mt-3 flex-row items-center justify-between border-t pt-2.5"
          style={{ borderTopColor: colors.border.light }}
        >
          <Text className="text-xs" style={{ color: colors.text.secondary }}>
            Port:{' '}
            <Text className="font-bold">
              {decoy.port !== null ? decoy.port : 'Unassigned'}
            </Text>
          </Text>
          <Text className="text-xs" style={{ color: colors.text.muted }}>
            Uptime:{' '}
            <Text
              className="font-semibold"
              style={{ color: colors.text.primary }}
            >
              {decoy.uptime}
            </Text>
          </Text>
        </View>
      </Card>
    </TouchableOpacity>
  );
}
