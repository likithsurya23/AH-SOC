import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';
import type { ThreatSummary } from '../types/dashboard.types';

interface ThreatOverviewProps {
  summary: ThreatSummary;
}

export function ThreatOverview({ summary }: ThreatOverviewProps) {
  const total = Math.max(summary.totalCandidateIndicators, 1);

  return (
    <View className="mt-5">
      <View className="mb-3 flex-row items-center justify-between">
        <Text
          className="text-base font-bold"
          style={{ color: colors.text.primary }}
        >
          Threat Intelligence
        </Text>
        <TouchableOpacity
          onPress={() => {
            console.log('[Dashboard] Review IOCs pressed');
            router.push('/(protected)/(tabs)/threats');
          }}
          accessibilityRole="button"
        >
          <Text
            className="text-xs font-semibold"
            style={{ color: colors.brand.primary }}
          >
            Review IOCs →
          </Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => {
          console.log('[Dashboard] Threat Intelligence card pressed');
          router.push('/(protected)/(tabs)/threats');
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
            <View>
              <Text
                className="text-xs font-medium"
                style={{ color: colors.text.muted }}
              >
                Candidate Indicators (Unconfirmed)
              </Text>
              <Text
                className="mt-0.5 text-2xl font-bold"
                style={{ color: colors.text.primary }}
              >
                {summary.totalCandidateIndicators}
              </Text>
            </View>

            <Badge
              label={`${summary.pendingReviews} Pending Review`}
              variant="warning"
            />
          </View>

          <View
            className="mt-4 border-t pt-3"
            style={{ borderTopColor: colors.border.light }}
          >
            {summary.distribution.map((item) => {
              const pct = Math.max(
                Math.round((item.count / total) * 100),
                4
              );
              return (
                <View key={item.severity} className="mb-2.5 last:mb-0">
                  <View className="mb-1 flex-row items-center justify-between">
                    <Text
                      className="text-xs font-semibold"
                      style={{ color: colors.text.secondary }}
                    >
                      {item.severity}
                    </Text>
                    <Text
                      className="text-xs font-bold"
                      style={{ color: colors.text.primary }}
                    >
                      {item.count}
                    </Text>
                  </View>
                  <View
                    className="h-2 w-full overflow-hidden rounded-full"
                    style={{ backgroundColor: colors.background.primary }}
                  >
                    <View
                      className="h-full rounded-full"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: item.color,
                      }}
                    />
                  </View>
                </View>
              );
            })}
          </View>
        </Card>
      </TouchableOpacity>
    </View>
  );
}
