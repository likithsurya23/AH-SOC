import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';
import type { ReviewStatus, ThreatIndicator } from '../types/threat.types';

const STATUS_BADGE: Record<ReviewStatus, BadgeVariant> = {
  Pending: 'warning',
  Approved: 'success',
  Rejected: 'neutral',
};

interface IndicatorCardProps {
  indicator: ThreatIndicator;
  onPress: () => void;
}

export function IndicatorCard({ indicator, onPress }: IndicatorCardProps) {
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
          <View className="flex-row items-center gap-2">
            <Badge label={indicator.type} variant="info" />
            <Text
              className="text-[11px] font-semibold"
              style={{ color: colors.text.muted }}
            >
              {indicator.id}
            </Text>
          </View>

          <View className="flex-row items-center">
            <Badge
              label={indicator.reviewStatus}
              variant={STATUS_BADGE[indicator.reviewStatus]}
            />
            <Ionicons
              name="chevron-forward"
              size={16}
              color={colors.text.muted}
              style={{ marginLeft: 6 }}
            />
          </View>
        </View>

        <Text
          className="mt-2.5 text-sm font-bold"
          style={{ color: colors.text.primary }}
          numberOfLines={1}
        >
          {indicator.value}
        </Text>

        <View
          className="mt-3 flex-row items-center justify-between border-t pt-2.5"
          style={{ borderTopColor: colors.border.light }}
        >
          <Text className="text-xs" style={{ color: colors.text.secondary }}>
            {indicator.sourceService}
          </Text>
          <Text className="text-xs" style={{ color: colors.text.muted }}>
            Observed: {indicator.observedAt}
          </Text>
        </View>
      </Card>
    </TouchableOpacity>
  );
}
