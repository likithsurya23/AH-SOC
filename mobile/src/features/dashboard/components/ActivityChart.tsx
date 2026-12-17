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
import { ErrorState } from '@/components/feedback/ErrorState';
import { LoadingIndicator } from '@/components/feedback/LoadingIndicator';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';
import type {
  ActivitySeriesSummary,
  ServiceFilter,
  TimeRange,
} from '../types/dashboard.types';

const TIME_RANGES: TimeRange[] = ['1H', '24H', '7D', '30D'];
const SERVICE_FILTERS: ServiceFilter[] = ['All', 'SSH', 'HTTP', 'Database'];

function isSkiaViewApiReady(): boolean {
  const skiaViewApi = (
    globalThis as { SkiaViewApi?: { allocateNativeId?: unknown } }
  ).SkiaViewApi;
  return typeof skiaViewApi?.allocateNativeId === 'function';
}

interface ActiveCrosshairProps {
  x: SharedValue<number>;
  y: SharedValue<number>;
  top: number;
  bottom: number;
}

function ActiveCrosshair({ x, y, top, bottom }: ActiveCrosshairProps) {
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
      <SkiaCircle cx={x} cy={y} r={6} color="rgba(215, 25, 32, 0.22)" />
      <SkiaCircle cx={x} cy={y} r={3.5} color={colors.brand.primary} />
    </>
  );
}

interface ActivityChartProps {
  activity: ActivitySeriesSummary | null;
  timeRange: TimeRange;
  serviceFilter: ServiceFilter;
  loading: boolean;
  error: string | null;
  onChangeTimeRange: (range: TimeRange) => void;
  onChangeServiceFilter: (filter: ServiceFilter) => void;
  onRetry: () => void;
}

export function ActivityChart({
  activity,
  timeRange,
  serviceFilter,
  loading,
  error,
  onChangeTimeRange,
  onChangeServiceFilter,
  onRetry,
}: ActivityChartProps) {
  const { state, isActive } = useChartPressState({
    x: 0,
    y: { interactions: 0 },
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
  const points = activity?.points ?? [];
  const activePoint =
    activeIndex !== null && points[activeIndex] ? points[activeIndex] : null;
  const maxVal = activity ? Math.max(activity.peakInteractions, 1) : 1;
  const midVal = Math.round(maxVal / 2);

  return (
    <View className="mt-5">
      <View className="mb-3 flex-row items-center justify-between">
        <Text
          className="text-base font-bold"
          style={{ color: colors.text.primary }}
        >
          Interaction Activity
        </Text>
        <Text className="text-[11px]" style={{ color: colors.text.muted }}>
          Touch & drag chart
        </Text>
      </View>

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
        {/* Time Filters */}
        <View className="flex-row items-center justify-between">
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
                    console.log('[Dashboard] ActivityChart time range pressed:', range);
                    onChangeTimeRange(range);
                  }}
                  className="rounded-lg px-3 py-1.5"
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

          {activePoint ? (
            <View
              className="rounded-lg px-2.5 py-1"
              style={{ backgroundColor: '#FEF2F2' }}
            >
              <Text
                className="text-[11px] font-bold"
                style={{ color: colors.brand.primary }}
              >
                {activePoint.timestamp}: {activePoint.interactions}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Service Filters */}
        <View className="mt-3 flex-row gap-2">
          {SERVICE_FILTERS.map((filter) => {
            const selected = serviceFilter === filter;
            return (
              <TouchableOpacity
                key={filter}
                onPress={() => {
                  console.log('[Dashboard] ActivityChart service filter pressed:', filter);
                  onChangeServiceFilter(filter);
                }}
                className="rounded-full border px-3 py-1"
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
                      : colors.text.muted,
                  }}
                >
                  {filter}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Chart Area */}
        <View className="mt-4">
          {loading ? (
            <LoadingIndicator compact message="Updating analytics..." />
          ) : error ? (
            <ErrorState message={error} onRetry={onRetry} />
          ) : points.length === 0 ? (
            <EmptyState
              title="No interaction data"
              description="No telemetry recorded for this filter."
            />
          ) : !skiaReady ? (
            <EmptyState
              icon="hardware-chip-outline"
              title="Skia chart requires a development build"
              description="Run 'npx expo run:android' to link react-native-skia 2.15.7 native bindings. Filters and summary metrics remain active."
            />
          ) : (
            <View>
              <View className="flex-row">
                {/* Y-axis labels */}
                <View className="mr-2 h-44 justify-between py-1">
                  <Text
                    className="text-[10px]"
                    style={{ color: colors.text.muted }}
                  >
                    {maxVal}
                  </Text>
                  <Text
                    className="text-[10px]"
                    style={{ color: colors.text.muted }}
                  >
                    {midVal}
                  </Text>
                  <Text
                    className="text-[10px]"
                    style={{ color: colors.text.muted }}
                  >
                    0
                  </Text>
                </View>

                {/* Victory Native XL + Skia Canvas */}
                <View className="relative h-44 flex-1">
                  {/* Subtle horizontal grid lines */}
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
                      data={points}
                      xKey="index"
                      yKeys={['interactions']}
                      chartPressState={state}
                      domainPadding={{ top: 18, bottom: 2, left: 6, right: 6 }}
                    >
                      {({ points: chartPoints, chartBounds }) => (
                        <>
                          <Area
                            points={chartPoints.interactions}
                            y0={chartBounds.bottom}
                            curveType="natural"
                            animate={{ type: 'timing', duration: 300 }}
                          >
                            <LinearGradient
                              start={vec(0, chartBounds.top)}
                              end={vec(0, chartBounds.bottom)}
                              colors={[
                                'rgba(215, 25, 32, 0.30)',
                                'rgba(215, 25, 32, 0.02)',
                              ]}
                            />
                          </Area>
                          <Line
                            points={chartPoints.interactions}
                            color={colors.brand.primary}
                            strokeWidth={2.5}
                            curveType="natural"
                            animate={{ type: 'timing', duration: 300 }}
                          />
                          {isActive ? (
                            <ActiveCrosshair
                              x={state.x.position}
                              y={state.y.interactions.position}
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

              {/* X-axis labels */}
              <View className="ml-6 mt-1.5 flex-row justify-between">
                {points.map((pt) => (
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

        {/* Summary Stats */}
        {activity ? (
          <View
            className="mt-4 flex-row justify-between border-t pt-3"
            style={{ borderTopColor: colors.border.light }}
          >
            <View>
              <Text
                className="text-[11px]"
                style={{ color: colors.text.muted }}
              >
                Total Interactions
              </Text>
              <Text
                className="mt-0.5 text-sm font-bold"
                style={{ color: colors.text.primary }}
              >
                {activity.totalInteractions.toLocaleString()}
              </Text>
            </View>

            <View className="items-center">
              <Text
                className="text-[11px]"
                style={{ color: colors.text.muted }}
              >
                Peak Activity
              </Text>
              <Text
                className="mt-0.5 text-sm font-bold"
                style={{ color: colors.brand.primary }}
              >
                {activity.peakInteractions.toLocaleString()}
              </Text>
            </View>

            <View className="items-end">
              <Text
                className="text-[11px]"
                style={{ color: colors.text.muted }}
              >
                Avg / Interval
              </Text>
              <Text
                className="mt-0.5 text-sm font-bold"
                style={{ color: colors.text.primary }}
              >
                {activity.averagePerInterval.toLocaleString()}
              </Text>
            </View>
          </View>
        ) : null}
      </Card>
    </View>
  );
}
