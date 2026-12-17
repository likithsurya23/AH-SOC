import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';
import type { DashboardStat } from '../types/dashboard.types';

interface MetricCardProps {
  stat: DashboardStat;
  onPress: () => void;
}

export function MetricCard({ stat, onPress }: MetricCardProps) {
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      className="mb-3 w-[48.5%]"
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
          <View
            className="h-9 w-9 items-center justify-center rounded-xl"
            style={{ backgroundColor: stat.bgColor }}
          >
            <Ionicons name={stat.icon} size={19} color={stat.iconColor} />
          </View>
          <Ionicons
            name="chevron-forward"
            size={15}
            color={colors.text.disabled}
          />
        </View>

        <Text
          className="mt-3 text-2xl font-bold"
          style={{ color: colors.text.primary }}
        >
          {stat.value}
        </Text>

        <Text
          className="mt-0.5 text-xs font-semibold"
          style={{ color: colors.text.secondary }}
        >
          {stat.title}
        </Text>

        <Text
          className="mt-1 text-[11px]"
          style={{ color: colors.text.muted }}
          numberOfLines={1}
        >
          {stat.subtitle}
        </Text>
      </Card>
    </TouchableOpacity>
  );
}
