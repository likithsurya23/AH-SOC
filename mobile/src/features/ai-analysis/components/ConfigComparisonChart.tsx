import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { CartesianChart, HorizontalBar } from 'victory-native';
import { ChartErrorBoundary } from '@/components/feedback/ChartErrorBoundary';
import { EmptyState } from '@/components/feedback/EmptyState';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';
import { isSkiaViewApiReady } from '@/utils/skia';
import type {
  EvaluationConfigResult,
  EvaluationMetricKey,
} from '../types/ai-analysis.types';

const METRIC_OPTIONS: {
  key: EvaluationMetricKey;
  label: string;
  unit: string;
}[] = [
  { key: 'replyRealism', label: 'Reply Realism', unit: '%' },
  { key: 'contradictions', label: 'Contradictions', unit: '/ses' },
  { key: 'medianLatency', label: 'Median Latency', unit: 'ms' },
  { key: 'p95Latency', label: 'P95 Latency', unit: 'ms' },
  { key: 'timeouts', label: 'Timeouts', unit: '%' },
  { key: 'fallbacks', label: 'Fallbacks', unit: '%' },
];

function extractMetricValue(
  config: EvaluationConfigResult,
  key: EvaluationMetricKey
): number {
  switch (key) {
    case 'replyRealism':
      return config.replyRealismScore ?? 0;
    case 'contradictions':
      return config.contradictionsPerSession;
    case 'medianLatency':
      return config.medianLatencyMs;
    case 'p95Latency':
      return config.p95LatencyMs;
    case 'timeouts':
      return config.timeoutRate;
    case 'fallbacks':
      return config.fallbackRate ?? 0;
  }
}

interface ConfigComparisonChartProps {
  configs: EvaluationConfigResult[];
  selectedMetric: EvaluationMetricKey;
  onSelectMetric: (metric: EvaluationMetricKey) => void;
}

export function ConfigComparisonChart({
  configs,
  selectedMetric,
  onSelectMetric,
}: ConfigComparisonChartProps) {
  const skiaReady = isSkiaViewApiReady();
  const activeOption =
    METRIC_OPTIONS.find((m) => m.key === selectedMetric) ?? METRIC_OPTIONS[0];

  const chartData = configs.map((cfg, index) => ({
    index,
    name: cfg.shortName,
    value: extractMetricValue(cfg, selectedMetric),
  }));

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
        Configuration Comparison ({activeOption.label})
      </Text>

      <View className="mt-3 flex-row flex-wrap gap-1.5">
        {METRIC_OPTIONS.map((opt) => {
          const selected = opt.key === selectedMetric;
          return (
            <TouchableOpacity
              key={opt.key}
              onPress={() => {
                console.log('[AIAnalysis] Evaluation metric pressed:', opt.key);
                onSelectMetric(opt.key);
              }}
              className="rounded-full border px-2.5 py-1"
              style={{
                borderColor: selected
                  ? colors.brand.primary
                  : colors.border.light,
                backgroundColor: selected
                  ? '#FEF2F2'
                  : colors.background.surface,
              }}
              accessibilityRole="button"
            >
              <Text
                className="text-[11px] font-semibold"
                style={{
                  color: selected
                    ? colors.brand.primary
                    : colors.text.secondary,
                }}
              >
                {opt.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View className="mt-4">
        {configs.length === 0 ? (
          <EmptyState
            title="No benchmark results"
            description="Select an experiment to compare configurations."
          />
        ) : !skiaReady ? (
          <EmptyState
            icon="bar-chart-outline"
            title="Skia bar chart requires a development build"
            description="Run 'npx expo run:android' to render horizontal Skia bars. Detailed metrics are listed below."
          />
        ) : (
          <View className="flex-row items-center">
            <View className="mr-2 h-44 justify-around py-1">
              {configs.map((cfg) => (
                <Text
                  key={cfg.id}
                  className="text-[11px] font-semibold"
                  style={{ color: colors.text.secondary }}
                >
                  {cfg.shortName}
                </Text>
              ))}
            </View>

            <View className="h-44 flex-1">
              <ChartErrorBoundary>
                <CartesianChart
                  data={chartData}
                  xKey="index"
                  yKeys={['value']}
                  orientation="horizontal"
                  domainPadding={{ top: 14, bottom: 14, left: 4, right: 18 }}
                >
                  {({ points, chartBounds }) => (
                    <HorizontalBar
                      points={points.value}
                      chartBounds={chartBounds}
                      color={colors.brand.primary}
                      barWidth={18}
                      roundedCorners={{ topRight: 6, bottomRight: 6 }}
                      animate={{ type: 'timing', duration: 300 }}
                    />
                  )}
                </CartesianChart>
              </ChartErrorBoundary>
            </View>

            <View className="ml-2 h-44 justify-around py-1">
              {configs.map((cfg) => {
                const raw =
                  selectedMetric === 'fallbacks' && cfg.fallbackRate === null
                    ? 'N/A'
                    : `${extractMetricValue(cfg, selectedMetric)}${activeOption.unit}`;
                return (
                  <Text
                    key={cfg.id}
                    className="text-right text-[11px] font-bold"
                    style={{ color: colors.text.primary }}
                  >
                    {raw}
                  </Text>
                );
              })}
            </View>
          </View>
        )}
      </View>
    </Card>
  );
}
