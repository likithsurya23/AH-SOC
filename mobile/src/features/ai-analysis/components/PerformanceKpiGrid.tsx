import React from 'react';
import { Text, View } from 'react-native';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';
import type { AIPerformanceData } from '../types/ai-analysis.types';

interface PerformanceKpiGridProps {
  data: AIPerformanceData;
}

export function PerformanceKpiGrid({ data }: PerformanceKpiGridProps) {
  const items = [
    {
      label: 'Total Responses',
      value: data.totalResponses.toLocaleString(),
      accent: colors.text.primary,
    },
    {
      label: 'Median Latency',
      value: `${data.medianLatencyMs} ms`,
      accent: colors.brand.primary,
    },
    {
      label: 'P95 Latency',
      value: `${data.p95LatencyMs} ms`,
      accent: colors.text.primary,
    },
    {
      label: 'Timeout Rate',
      value: `${data.timeoutRate}%`,
      accent:
        data.timeoutRate > 0 ? colors.status.warning : colors.status.success,
    },
  ];

  return (
    <View className="mt-4 flex-row flex-wrap justify-between">
      {items.map((item) => (
        <Card
          key={item.label}
          className="mb-3 w-[48.5%] p-4"
          style={{
            borderColor: colors.border.light,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.04,
            shadowRadius: 8,
            elevation: 2,
          }}
        >
          <Text className="text-xs" style={{ color: colors.text.muted }}>
            {item.label}
          </Text>
          <Text
            className="mt-1.5 text-xl font-bold"
            style={{ color: item.accent }}
          >
            {item.value}
          </Text>
        </Card>
      ))}
    </View>
  );
}
