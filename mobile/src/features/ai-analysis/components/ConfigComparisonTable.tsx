import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';
import type { EvaluationConfigResult } from '../types/ai-analysis.types';

interface ConfigComparisonTableProps {
  configs: EvaluationConfigResult[];
  onRateRealism?: (config: EvaluationConfigResult) => void;
}

export function ConfigComparisonTable({
  configs,
  onRateRealism,
}: ConfigComparisonTableProps) {
  return (
    <View className="mt-4">
      <Text
        className="mb-3 text-sm font-bold"
        style={{ color: colors.text.primary }}
      >
        Detailed Configuration Matrix
      </Text>

      {configs.map((cfg) => (
        <Card
          key={cfg.id}
          className="mb-3 p-4"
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
            <View className="flex-row items-center">
              <View
                className="mr-2.5 h-3 w-3 rounded-full"
                style={{ backgroundColor: cfg.color }}
              />
              <Text
                className="text-sm font-bold"
                style={{ color: colors.text.primary }}
              >
                {cfg.name}
              </Text>
            </View>

            {onRateRealism ? (
              <TouchableOpacity
                onPress={() => onRateRealism(cfg)}
                className="rounded-lg border px-2.5 py-1"
                style={{
                  borderColor: colors.brand.primary,
                  backgroundColor: 'rgba(215, 25, 32, 0.06)',
                }}
                accessibilityRole="button"
              >
                <Text
                  className="text-[11px] font-semibold"
                  style={{ color: colors.brand.primary }}
                >
                  {cfg.replyRealismScore === null ? 'Rate Realism' : 'Edit Realism'}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>

          <View
            className="mt-3 flex-row flex-wrap justify-between border-t pt-3"
            style={{ borderTopColor: colors.border.light }}
          >
            <View className="w-[32%] pb-2.5">
              <Text className="text-[11px]" style={{ color: colors.text.muted }}>
                Realism
              </Text>
              <Text
                className="mt-0.5 text-xs font-bold"
                style={{
                  color:
                    cfg.replyRealismScore === null
                      ? colors.text.muted
                      : colors.text.primary,
                }}
              >
                {cfg.replyRealismScore === null
                  ? 'Pending review'
                  : `${cfg.replyRealismScore}%`}
              </Text>
            </View>

            <View className="w-[32%] pb-2.5">
              <Text className="text-[11px]" style={{ color: colors.text.muted }}>
                Contradictions
              </Text>
              <Text
                className="mt-0.5 text-xs font-bold"
                style={{ color: colors.text.primary }}
              >
                {cfg.contradictionsPerSession}/ses
              </Text>
            </View>

            <View className="w-[32%] pb-2.5">
              <Text className="text-[11px]" style={{ color: colors.text.muted }}>
                Median
              </Text>
              <Text
                className="mt-0.5 text-xs font-bold"
                style={{ color: colors.text.primary }}
              >
                {cfg.medianLatencyMs} ms
              </Text>
            </View>

            <View className="w-[32%]">
              <Text className="text-[11px]" style={{ color: colors.text.muted }}>
                P95 Latency
              </Text>
              <Text
                className="mt-0.5 text-xs font-bold"
                style={{ color: colors.text.primary }}
              >
                {cfg.p95LatencyMs} ms
              </Text>
            </View>

            <View className="w-[32%]">
              <Text className="text-[11px]" style={{ color: colors.text.muted }}>
                Timeouts
              </Text>
              <Text
                className="mt-0.5 text-xs font-bold"
                style={{ color: colors.text.primary }}
              >
                {cfg.timeoutRate}%
              </Text>
            </View>

            <View className="w-[32%]">
              <Text className="text-[11px]" style={{ color: colors.text.muted }}>
                Fallbacks
              </Text>
              <Text
                className="mt-0.5 text-xs font-bold"
                style={{ color: colors.text.primary }}
              >
                {cfg.fallbackRate === null
                  ? 'Not applicable'
                  : `${cfg.fallbackRate}%`}
              </Text>
            </View>
          </View>
        </Card>
      ))}
    </View>
  );
}
