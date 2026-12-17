import React from 'react';
import { Text, View } from 'react-native';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';
import type { ReviewStatus, ThreatIndicator } from '../types/threat.types';

const STATUS_BADGE: Record<ReviewStatus, BadgeVariant> = {
  Pending: 'warning',
  Approved: 'success',
  Rejected: 'neutral',
};

interface IndicatorSummaryProps {
  indicator: ThreatIndicator;
}

export function IndicatorSummary({ indicator }: IndicatorSummaryProps) {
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
        <View className="flex-row items-center gap-2">
          <Badge label={indicator.type} variant="info" />
          <Text
            className="text-xs font-bold"
            style={{ color: colors.text.muted }}
          >
            {indicator.id}
          </Text>
        </View>

        <Badge
          label={indicator.reviewStatus}
          variant={STATUS_BADGE[indicator.reviewStatus]}
        />
      </View>

      <Text
        selectable
        className="mt-3 text-base font-bold"
        style={{ color: colors.text.primary }}
      >
        {indicator.value}
      </Text>

      <View
        className="mt-4 flex-row flex-wrap justify-between border-t pt-3.5"
        style={{ borderTopColor: colors.border.light }}
      >
        <View className="w-[48%] pb-3">
          <Text className="text-[11px]" style={{ color: colors.text.muted }}>
            First Seen
          </Text>
          <Text
            className="mt-0.5 text-xs font-semibold"
            style={{ color: colors.text.primary }}
          >
            {indicator.firstSeen}
          </Text>
        </View>

        <View className="w-[48%] pb-3">
          <Text className="text-[11px]" style={{ color: colors.text.muted }}>
            Last Seen
          </Text>
          <Text
            className="mt-0.5 text-xs font-semibold"
            style={{ color: colors.text.primary }}
          >
            {indicator.lastSeen}
          </Text>
        </View>

        <View className="w-[48%]">
          <Text className="text-[11px]" style={{ color: colors.text.muted }}>
            Occurrence Count
          </Text>
          <Text
            className="mt-0.5 text-xs font-bold"
            style={{ color: colors.text.primary }}
          >
            {indicator.occurrenceCount}
          </Text>
        </View>

        <View className="w-[48%]">
          <Text className="text-[11px]" style={{ color: colors.text.muted }}>
            Source Service
          </Text>
          <Text
            className="mt-0.5 text-xs font-semibold"
            style={{ color: colors.text.primary }}
          >
            {indicator.sourceService}
          </Text>
        </View>
      </View>
    </Card>
  );
}
