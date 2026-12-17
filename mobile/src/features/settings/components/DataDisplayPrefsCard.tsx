import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';
import type {
  RefreshIntervalSeconds,
  TimeFormatOption,
} from '../types/settings.types';

const INTERVALS: RefreshIntervalSeconds[] = [15, 30, 60];
const TIME_FORMATS: { value: TimeFormatOption; label: string }[] = [
  { value: '12h', label: '12-hour' },
  { value: '24h', label: '24-hour' },
];

interface DataDisplayPrefsCardProps {
  refreshIntervalSeconds: RefreshIntervalSeconds;
  timeFormat: TimeFormatOption;
  onChangeRefreshInterval: (seconds: RefreshIntervalSeconds) => void;
  onChangeTimeFormat: (format: TimeFormatOption) => void;
}

export function DataDisplayPrefsCard({
  refreshIntervalSeconds,
  timeFormat,
  onChangeRefreshInterval,
  onChangeTimeFormat,
}: DataDisplayPrefsCardProps) {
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
        Data & Display
      </Text>

      {/* Refresh Interval */}
      <View className="mt-3.5">
        <View className="flex-row items-center">
          <Ionicons
            name="refresh-outline"
            size={16}
            color={colors.brand.primary}
          />
          <Text
            className="ml-2 text-xs font-semibold"
            style={{ color: colors.text.secondary }}
          >
            Fallback Data Refresh Interval
          </Text>
        </View>

        <View
          className="mt-2 flex-row rounded-xl p-1"
          style={{ backgroundColor: colors.background.primary }}
        >
          {INTERVALS.map((sec) => {
            const selected = refreshIntervalSeconds === sec;
            return (
              <TouchableOpacity
                key={sec}
                onPress={() => onChangeRefreshInterval(sec)}
                className="flex-1 items-center rounded-lg py-2"
                style={{
                  backgroundColor: selected
                    ? colors.brand.primary
                    : 'transparent',
                }}
                accessibilityRole="button"
              >
                <Text
                  className="text-xs font-bold"
                  style={{
                    color: selected
                      ? colors.text.inverse
                      : colors.text.secondary,
                  }}
                >
                  {sec}s
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Time Format */}
      <View
        className="mt-4 border-t pt-4"
        style={{ borderTopColor: colors.border.light }}
      >
        <View className="flex-row items-center">
          <Ionicons
            name="time-outline"
            size={16}
            color={colors.brand.primary}
          />
          <Text
            className="ml-2 text-xs font-semibold"
            style={{ color: colors.text.secondary }}
          >
            Time Format
          </Text>
        </View>

        <View
          className="mt-2 flex-row rounded-xl p-1"
          style={{ backgroundColor: colors.background.primary }}
        >
          {TIME_FORMATS.map((opt) => {
            const selected = timeFormat === opt.value;
            return (
              <TouchableOpacity
                key={opt.value}
                onPress={() => onChangeTimeFormat(opt.value)}
                className="flex-1 items-center rounded-lg py-2"
                style={{
                  backgroundColor: selected
                    ? colors.brand.primary
                    : 'transparent',
                }}
                accessibilityRole="button"
              >
                <Text
                  className="text-xs font-bold"
                  style={{
                    color: selected
                      ? colors.text.inverse
                      : colors.text.secondary,
                  }}
                >
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </Card>
  );
}
