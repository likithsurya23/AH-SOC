import React from 'react';
import { Text, View } from 'react-native';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';
import type { DecoyItem } from '../types/decoy.types';
import { DECOY_STATUS_BADGE } from './DecoyCard';

interface DecoyDetailsSummaryProps {
  decoy: DecoyItem;
}

export function DecoyDetailsSummary({ decoy }: DecoyDetailsSummaryProps) {
  return (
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
        <View>
          <Text
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: colors.text.muted }}
          >
            Decoy ID
          </Text>
          <Text
            className="mt-0.5 text-lg font-bold"
            style={{ color: colors.text.primary }}
          >
            {decoy.id}
          </Text>
        </View>

        <Badge
          label={decoy.status}
          variant={DECOY_STATUS_BADGE[decoy.status]}
        />
      </View>

      <View
        className="mt-3.5 flex-row flex-wrap justify-between border-t pt-3.5"
        style={{ borderTopColor: colors.border.light }}
      >
        <View className="w-[48%] pb-3">
          <Text className="text-[11px]" style={{ color: colors.text.muted }}>
            Service Type
          </Text>
          <Text
            className="mt-0.5 text-xs font-bold"
            style={{ color: colors.text.primary }}
          >
            {decoy.name} ({decoy.serviceType})
          </Text>
        </View>

        <View className="w-[48%] pb-3">
          <Text className="text-[11px]" style={{ color: colors.text.muted }}>
            Listening Port
          </Text>
          <Text
            className="mt-0.5 text-xs font-bold"
            style={{ color: colors.text.primary }}
          >
            {decoy.port !== null ? decoy.port : 'Unassigned'}
          </Text>
        </View>

        <View className="w-[48%] pb-3">
          <Text className="text-[11px]" style={{ color: colors.text.muted }}>
            Uptime
          </Text>
          <Text
            className="mt-0.5 text-xs font-bold"
            style={{ color: colors.text.primary }}
          >
            {decoy.uptime}
          </Text>
        </View>

        <View className="w-[48%] pb-3">
          <Text className="text-[11px]" style={{ color: colors.text.muted }}>
            Host Node
          </Text>
          <Text
            className="mt-0.5 text-xs font-bold"
            style={{ color: colors.text.primary }}
          >
            {decoy.deployment.hostNode}
          </Text>
        </View>

        <View className="w-full pb-2">
          <Text className="text-[11px]" style={{ color: colors.text.muted }}>
            Container
          </Text>
          <Text
            className="mt-0.5 text-xs font-semibold"
            style={{ color: colors.text.secondary }}
          >
            {decoy.deployment.containerName}
          </Text>
        </View>

        <View className="w-full">
          <Text className="text-[11px]" style={{ color: colors.text.muted }}>
            Image
          </Text>
          <Text
            className="mt-0.5 text-xs font-semibold"
            style={{ color: colors.text.secondary }}
          >
            {decoy.deployment.image}
          </Text>
        </View>
      </View>
    </Card>
  );
}
