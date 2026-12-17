import React, { useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import {
  Circle as SkiaCircle,
  Line as SkiaLine,
  LinearGradient,
  vec,
} from 'react-native-skia';
import {
  runOnJS,
  useAnimatedReaction,
  useDerivedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { Area, CartesianChart, Line, useChartPressState } from 'victory-native';
import { ChartErrorBoundary } from '@/components/feedback/ChartErrorBoundary';
import { EmptyState } from '@/components/feedback/EmptyState';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';
import { isSkiaViewApiReady } from '@/utils/skia';
import type { AITimeRange, LatencyPoint } from '../types/ai-analysis.types';

const TIME_RANGES: AITimeRange[] = ['1H', '24H', '7D'];

interface CrosshairProps {
  x: SharedValue<number>;
  y: SharedValue<number>;
  top: number;
  bottom: number;
}

function LatencyCrosshair({ x, y, top, bottom }: CrosshairProps) {
  const p1 = useDerivedValue(() => vec(x.value, top));
  const p2 = useDerivedValue(() => vec(x.value, bottom));

  return (
    <>
      <SkiaLine
        p1={p1}
        p2={p2}
        color="rgba(215, 25, 32, 0.45)"
        strokeWidth={1.5}
      />
      <SkiaCircle cx={x} cy={y} r={5.5} color="rgba(215, 25, 32, 0.2)" />
      <SkiaCircle cx={x} cy={y} r={3.5} color={colors.brand.primary} />
    </>
  );
}

interface LatencyTrendChartProps {
  series: LatencyPoint[];
  timeRange: AITimeRange;
  onChangeTimeRange: (range: AITimeRange) => void;
  onRetry: () => void;
}

export function LatencyTrendChart({
  series,
  timeRange,
  onChangeTimeRange,
  onRetry,
}: LatencyTrendChartProps) {
  const { state, isActive } = useChartPressState({
    x: 0,
    y: { medianMs: 0, p95Ms: 0 },
  });
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  useAnimatedReaction(
    () => ({
      active: state.isActive.value,
      idx: state.matchedIndex.value,
    }),
    (current, previous) => {
      if (
        current.active !== previous?.active ||
        current.idx !== previous?.idx
      ) {
        runOnJS(setActiveIndex)(current.active ? current.idx : null);
      }
    }
  );

  const skiaReady = isSkiaViewApiReady();
  const activePoint =
    activeIndex !== null && series[activeIndex] ? series[activeIndex] : null;
  const maxMs = Math.max(...series.map((p) => p.p95Ms), 100);
  const midMs = Math.round(maxMs / 2);

  return (
    <Card
      className="mt-1 p-4"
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
        <Text
          className="text-sm font-bold"
          style={{ color: colors.text.primary }}
        >
          Response Latency Trend
        </Text>

        <View
          className="flex-row rounded-xl p-1"
          style={{ backgroundColor: colors.background.primary }}
        >
          {TIME_RANGES.map((range) => {
            const selected = timeRange === range;
            return (
              <TouchableOpacity
                key={range}
                onPress={() => {
                  console.log('[AIAnalysis] Latency time range pressed:', range);
                  onChangeTimeRange(range);
                }}
                className="rounded-lg px-2.5 py-1"
                style={{
                  backgroundColor: selected
                    ? colors.brand.primary
                    : 'transparent',
                }}
                accessibilityRole="button"
              >
                <Text
                  className="text-xs font-semibold"
                  style={{
                    color: selected
                      ? colors.text.inverse
                      : colors.text.secondary,
                  }}
                >
                  {range}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Legend & Tooltip */}
      <View className="mt-2.5 flex-row items-center justify-between">
        <View className="flex-row items-center gap-3">
          <View className="flex-row items-center">
            <View
              className="mr-1.5 h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: colors.brand.primary }}
            />
            <Text className="text-[11px]" style={{ color: colors.text.muted }}>
              Median
            </Text>
          </View>
          <View className="flex-row items-center">
            <View
              className="mr-1.5 h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: colors.neutral.charcoal }}
            />
            <Text className="text-[11px]" style={{ color: colors.text.muted }}>
              P95
            </Text>
          </View>
        </View>

        {activePoint ? (
          <View
            className="rounded-lg px-2 py-1"
            style={{ backgroundColor: '#FEF2F2' }}
          >
            <Text
              className="text-[11px] font-bold"
              style={{ color: colors.brand.primary }}
            >
              {activePoint.timestamp} · {activePoint.medianMs}ms /{' '}
              {activePoint.p95Ms}ms
            </Text>
          </View>
        ) : null}
      </View>

      <View className="mt-3">
        {series.length === 0 ? (
          <EmptyState
            title="No latency telemetry"
            description="No response latency recorded for this interval."
          />
        ) : !skiaReady ? (
          <EmptyState
            icon="hardware-chip-outline"
            title="Skia chart requires a development build"
            description="Run 'npx expo run:android' to enable Skia latency charts."
          />
        ) : (
          <View>
            <View className="flex-row">
              <View className="mr-2 h-44 justify-between py-1">
                <Text
                  className="text-[10px]"
                  style={{ color: colors.text.muted }}
                >
                  {maxMs}ms
                </Text>
                <Text
                  className="text-[10px]"
                  style={{ color: colors.text.muted }}
                >
                  {midMs}ms
                </Text>
                <Text
                  className="text-[10px]"
                  style={{ color: colors.text.muted }}
                >
                  0
                </Text>
              </View>

              <View className="relative h-44 flex-1">
                <View
                  pointerEvents="none"
                  className="absolute inset-0 justify-between py-2"
                >
                  <View
                    className="h-[1px] w-full"
                    style={{ backgroundColor: colors.border.light }}
                  />
                  <View
                    className="h-[1px] w-full"
                    style={{ backgroundColor: colors.border.light }}
                  />
                  <View
                    className="h-[1px] w-full"
                    style={{ backgroundColor: colors.border.light }}
                  />
                </View>

                <ChartErrorBoundary onReset={onRetry}>
                  <CartesianChart
                    data={series}
                    xKey="index"
                    yKeys={['medianMs', 'p95Ms']}
                    chartPressState={state}
                    domainPadding={{ top: 16, bottom: 2, left: 6, right: 6 }}
                  >
                    {({ points: chartPoints, chartBounds }) => (
                      <>
                        <Area
                          points={chartPoints.medianMs}
                          y0={chartBounds.bottom}
                          curveType="natural"
                          animate={{ type: 'timing', duration: 300 }}
                        >
                          <LinearGradient
                            start={vec(0, chartBounds.top)}
                            end={vec(0, chartBounds.bottom)}
                            colors={[
                              'rgba(215, 25, 32, 0.28)',
                              'rgba(215, 25, 32, 0.02)',
                            ]}
                          />
                        </Area>
                        <Line
                          points={chartPoints.p95Ms}
                          color={colors.neutral.charcoal}
                          strokeWidth={1.8}
                          curveType="natural"
                          animate={{ type: 'timing', duration: 300 }}
                        />
                        <Line
                          points={chartPoints.medianMs}
                          color={colors.brand.primary}
                          strokeWidth={2.5}
                          curveType="natural"
                          animate={{ type: 'timing', duration: 300 }}
                        />
                        {isActive ? (
                          <LatencyCrosshair
                            x={state.x.position}
                            y={state.y.medianMs.position}
                            top={chartBounds.top}
                            bottom={chartBounds.bottom}
                          />
                        ) : null}
                      </>
                    )}
                  </CartesianChart>
                </ChartErrorBoundary>
              </View>
            </View>

            <View className="ml-8 mt-1.5 flex-row justify-between">
              {series.map((pt) => (
                <Text
                  key={pt.index}
                  className="text-[10px]"
                  style={{ color: colors.text.muted }}
                >
                  {pt.label}
                </Text>
              ))}
            </View>
          </View>
        )}
      </View>
    </Card>
  );
}
