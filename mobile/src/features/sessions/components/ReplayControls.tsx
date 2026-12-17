import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';
import type { ReplaySpeed } from '../hooks/useSessionReplay';

const SPEEDS: ReplaySpeed[] = [0.5, 1, 2];

interface ReplayControlsProps {
  isPlaying: boolean;
  speed: ReplaySpeed;
  currentStep: number;
  totalSteps: number;
  onTogglePlay: () => void;
  onChangeSpeed: (speed: ReplaySpeed) => void;
  onSeek: (step: number) => void;
}

export function ReplayControls({
  isPlaying,
  speed,
  currentStep,
  totalSteps,
  onTogglePlay,
  onChangeSpeed,
  onSeek,
}: ReplayControlsProps) {
  if (totalSteps === 0) return null;

  return (
    <Card
      className="mb-3 p-3.5"
      style={{ borderColor: colors.border.light }}
    >
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-2">
          <TouchableOpacity
            onPress={() => {
              console.log('[Replay] Previous step pressed:', currentStep - 1);
              onSeek(currentStep - 1);
            }}
            disabled={currentStep <= 0}
            className="h-9 w-9 items-center justify-center rounded-lg border"
            style={{
              borderColor: colors.border.light,
              opacity: currentStep <= 0 ? 0.45 : 1,
            }}
            accessibilityRole="button"
            accessibilityLabel="Previous step"
          >
            <Ionicons
              name="play-skip-back"
              size={15}
              color={colors.text.primary}
            />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              console.log('[Replay] Toggle play/pause pressed. Playing ->', !isPlaying);
              onTogglePlay();
            }}
            className="h-9 flex-row items-center rounded-lg px-3.5"
            style={{ backgroundColor: colors.brand.primary }}
            accessibilityRole="button"
            accessibilityLabel={isPlaying ? 'Pause replay' : 'Play replay'}
          >
            <Ionicons
              name={isPlaying ? 'pause' : 'play'}
              size={15}
              color={colors.text.inverse}
            />
            <Text className="ml-1.5 text-xs font-bold text-white">
              {isPlaying ? 'Pause' : 'Replay'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              console.log('[Replay] Next step pressed:', currentStep + 1);
              onSeek(currentStep + 1);
            }}
            disabled={currentStep >= totalSteps - 1}
            className="h-9 w-9 items-center justify-center rounded-lg border"
            style={{
              borderColor: colors.border.light,
              opacity: currentStep >= totalSteps - 1 ? 0.45 : 1,
            }}
            accessibilityRole="button"
            accessibilityLabel="Next step"
          >
            <Ionicons
              name="play-skip-forward"
              size={15}
              color={colors.text.primary}
            />
          </TouchableOpacity>
        </View>

        <View className="flex-row items-center gap-1">
          {SPEEDS.map((option) => {
            const selected = speed === option;
            return (
              <TouchableOpacity
                key={option}
                onPress={() => {
                  console.log('[Replay] Speed changed:', option);
                  onChangeSpeed(option);
                }}
                className="rounded-lg border px-2 py-1"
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
                  className="text-[11px] font-bold"
                  style={{
                    color: selected
                      ? colors.brand.primary
                      : colors.text.secondary,
                  }}
                >
                  {option}x
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Seekable step timeline */}
      <View className="mt-3">
        <View className="mb-1.5 flex-row items-center justify-between">
          <Text
            className="text-[11px] font-medium"
            style={{ color: colors.text.muted }}
          >
            Timeline Seek
          </Text>
          <Text
            className="text-[11px] font-bold"
            style={{ color: colors.text.primary }}
          >
            Step {currentStep + 1} / {totalSteps}
          </Text>
        </View>

        <View className="flex-row gap-1.5">
          {Array.from({ length: totalSteps }).map((_, idx) => {
            const reached = idx <= currentStep;
            return (
              <TouchableOpacity
                key={idx}
                onPress={() => {
                  console.log('[Replay] Timeline seek pressed: step', idx + 1);
                  onSeek(idx);
                }}
                className="h-2.5 flex-1 rounded-full"
                style={{
                  backgroundColor: reached
                    ? colors.brand.primary
                    : colors.background.secondary,
                }}
                accessibilityRole="button"
                accessibilityLabel={`Seek to step ${idx + 1}`}
              />
            );
          })}
        </View>
      </View>
    </Card>
  );
}
