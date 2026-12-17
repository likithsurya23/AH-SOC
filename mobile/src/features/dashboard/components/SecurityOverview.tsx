import React from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { colors } from '@/theme';
import type { DashboardStat } from '../types/dashboard.types';
import { MetricCard } from './MetricCard';

interface SecurityOverviewProps {
  stats: DashboardStat[];
}

export function SecurityOverview({ stats }: SecurityOverviewProps) {
  return (
    <View className="mt-5">
      <View className="mb-3 flex-row items-center justify-between">
        <Text
          className="text-base font-bold"
          style={{ color: colors.text.primary }}
        >
          Security Overview
        </Text>
        <Text className="text-[11px]" style={{ color: colors.text.muted }}>
          Tap card to inspect
        </Text>
      </View>

      <View className="flex-row flex-wrap justify-between">
        {stats.map((item) => (
          <MetricCard
            key={item.id}
            stat={item}
            onPress={() => {
              console.log('[Dashboard] Metric card pressed:', item.id, '->', item.route);
              router.push(item.route);
            }}
          />
        ))}
      </View>
    </View>
  );
}
