import React from 'react';
import { Text, View } from 'react-native';
import { Pie, PolarChart } from 'victory-native';
import { ChartErrorBoundary } from '@/components/feedback/ChartErrorBoundary';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';
import { isSkiaViewApiReady } from '@/utils/skia';
import type { AIPerformanceData } from '../types/ai-analysis.types';

interface ValidationBreakdownCardProps {
  data: AIPerformanceData;
}

export function ValidationBreakdownCard({ data }: ValidationBreakdownCardProps) {
  const skiaReady = isSkiaViewApiReady();
  const validationEnabled =
    data.validationEnabled &&
    data.validationPassRate !== null &&
    data.fallbackRate !== null;

  const pieData = validationEnabled
    ? [
        {
          label: 'Validation Passed',
          value: data.validationPassRate ?? 0,
          color: colors.status.success,
        },
        {
          label: 'Rule-Based Fallback',
          value: data.fallbackRate ?? 0,
          color: colors.brand.primary,
        },
      ]
    : [];

  return (
    <Card
      className="mt-4 p-4"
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
        className="text-sm font-bold"
        style={{ color: colors.text.primary }}
      >
        Validation & Fallback Breakdown
      </Text>

      {!validationEnabled ? (
        <View
          className="mt-3 rounded-xl border p-3.5"
          style={{
            backgroundColor: colors.background.primary,
            borderColor: colors.border.light,
          }}
        >
          <View className="flex-row justify-between pb-2">
            <Text className="text-xs" style={{ color: colors.text.muted }}>
              Validation Pass Rate
            </Text>
            <Text
              className="text-xs font-bold"
              style={{ color: colors.text.secondary }}
            >
              Not applicable
            </Text>
          </View>
          <View className="flex-row justify-between">
            <Text className="text-xs" style={{ color: colors.text.muted }}>
              Rule-Based Fallback Rate
            </Text>
            <Text
              className="text-xs font-bold"
              style={{ color: colors.text.secondary }}
            >
              Not applicable
            </Text>
          </View>
          <Text
            className="mt-2 text-[11px]"
            style={{ color: colors.text.muted }}
          >
            Simulator validation is disabled in {data.responderMode} mode.
          </Text>
        </View>
      ) : (
        <View className="mt-3 flex-row items-center">
          {skiaReady ? (
            <View className="mr-4 h-28 w-28">
              <ChartErrorBoundary>
                <PolarChart
                  data={pieData}
                  labelKey="label"
                  valueKey="value"
                  colorKey="color"
                >
                  <Pie.Chart innerRadius="60%">
                    {() => <Pie.Slice />}
                  </Pie.Chart>
                </PolarChart>
              </ChartErrorBoundary>
            </View>
          ) : null}

          <View className="flex-1">
            <View className="mb-3 flex-row items-center justify-between">
              <View className="flex-row items-center">
                <View
                  className="mr-2 h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: colors.status.success }}
                />
                <Text
                  className="text-xs"
                  style={{ color: colors.text.secondary }}
                >
                  Validation Pass Rate
                </Text>
              </View>
              <Text
                className="text-sm font-bold"
                style={{ color: colors.status.success }}
              >
                {data.validationPassRate}%
              </Text>
            </View>

            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center">
                <View
                  className="mr-2 h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: colors.brand.primary }}
                />
                <Text
                  className="text-xs"
                  style={{ color: colors.text.secondary }}
                >
                  Rule-Based Fallback
                </Text>
              </View>
              <Text
                className="text-sm font-bold"
                style={{ color: colors.brand.primary }}
              >
                {data.fallbackRate}%
              </Text>
            </View>
          </View>
        </View>
      )}
    </Card>
  );
}
