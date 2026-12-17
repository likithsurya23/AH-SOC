import React from 'react';
import { Text, View } from 'react-native';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';
import type { ReviewSummaryCounts } from '../types/threat.types';

interface ReviewSummaryCardProps {
  summary: ReviewSummaryCounts;
}

export function ReviewSummaryCard({ summary }: ReviewSummaryCardProps) {
  const items = [
    {
      label: 'Pending',
      count: summary.pending,
      color: colors.status.warning,
    },
    {
      label: 'Approved',
      count: summary.approved,
      color: colors.status.success,
    },
    {
      label: 'Rejected',
      count: summary.rejected,
      color: colors.text.muted,
    },
  ];

  return (
    <Card
      className="p-3.5"
      style={{
        borderColor: colors.border.light,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 8,
        elevation: 2,
      }}
    >
      <Text
        className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider"
        style={{ color: colors.text.muted }}
      >
        Administrator Review Summary
      </Text>

      <View className="flex-row justify-between">
        {items.map((item) => (
          <View
            key={item.label}
            className="w-[31.5%] items-center rounded-xl py-2.5"
            style={{ backgroundColor: colors.background.primary }}
          >
            <Text className="text-lg font-bold" style={{ color: item.color }}>
              {item.count}
            </Text>
            <Text
              className="mt-0.5 text-[11px] font-semibold"
              style={{ color: colors.text.secondary }}
            >
              {item.label}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}
