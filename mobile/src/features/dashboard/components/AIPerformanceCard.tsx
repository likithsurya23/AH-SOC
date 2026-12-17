import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';
import type { AISummary } from '../types/dashboard.types';

const ENGINE_BADGE: Record<AISummary['engineStatus'], BadgeVariant> = {
  Ready: 'success',
  Degraded: 'warning',
  Offline: 'critical',
};

interface AIPerformanceCardProps {
  summary: AISummary;
}

export function AIPerformanceCard({ summary }: AIPerformanceCardProps) {
  return (
    <View className="mt-2">
      <View className="mb-3 flex-row items-center justify-between">
        <Text
          className="text-base font-bold"
          style={{ color: colors.text.primary }}
        >
          Adaptive AI Performance
        </Text>
        <TouchableOpacity
          onPress={() => {
            console.log('[Dashboard] View AI analysis pressed');
            router.push('/(protected)/(tabs)/ai-analysis');
          }}
          accessibilityRole="button"
        >
          <Text
            className="text-xs font-semibold"
            style={{ color: colors.brand.primary }}
          >
            View analysis →
          </Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => {
          console.log('[Dashboard] AI Performance card pressed');
          router.push('/(protected)/(tabs)/ai-analysis');
        }}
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
                style={{ backgroundColor: '#F5F3FF' }}
              >
                <Ionicons
                  name="hardware-chip-outline"
                  size={20}
                  color="#7C3AED"
                />
              </View>
              <View className="flex-1">
                <Text
                  className="text-[11px] font-medium"
                  style={{ color: colors.text.muted }}
                >
                  Active Responder Mode
                </Text>
                <Text
                  className="mt-0.5 text-sm font-bold"
                  style={{ color: colors.text.primary }}
                  numberOfLines={1}
                >
                  {summary.responderMode}
                </Text>
              </View>
            </View>

            <Badge
              label={summary.engineStatus}
              variant={ENGINE_BADGE[summary.engineStatus]}
            />
          </View>

          <View
            className="mt-4 flex-row flex-wrap justify-between border-t pt-3"
            style={{ borderTopColor: colors.border.light }}
          >
            <View className="w-[48%] pb-3">
              <Text
                className="text-[11px]"
                style={{ color: colors.text.muted }}
              >
                Median Latency
              </Text>
              <Text
                className="mt-0.5 text-sm font-bold"
                style={{ color: colors.text.primary }}
              >
                {summary.medianLatencyMs !== null
                  ? `${summary.medianLatencyMs} ms`
                  : 'N/A'}
              </Text>
            </View>

            <View className="w-[48%] pb-3">
              <Text
                className="text-[11px]"
                style={{ color: colors.text.muted }}
              >
                P95 Latency
              </Text>
              <Text
                className="mt-0.5 text-sm font-bold"
                style={{ color: colors.text.primary }}
              >
                {summary.p95LatencyMs !== null
                  ? `${summary.p95LatencyMs} ms`
                  : 'N/A'}
              </Text>
            </View>

            <View className="w-[48%]">
              <Text
                className="text-[11px]"
                style={{ color: colors.text.muted }}
              >
                Validation Pass Rate
              </Text>
              <Text
                className="mt-0.5 text-sm font-bold"
                style={{ color: colors.status.success }}
              >
                {summary.validationPassRate !== null
                  ? `${summary.validationPassRate}%`
                  : 'N/A'}
              </Text>
            </View>

            <View className="w-[48%]">
              <Text
                className="text-[11px]"
                style={{ color: colors.text.muted }}
              >
                Rule-Based Fallback
              </Text>
              <Text
                className="mt-0.5 text-sm font-bold"
                style={{ color: colors.status.warning }}
              >
                {summary.fallbackRate !== null
                  ? `${summary.fallbackRate}%`
                  : 'N/A'}
              </Text>
            </View>
          </View>
        </Card>
      </TouchableOpacity>
    </View>
  );
}
