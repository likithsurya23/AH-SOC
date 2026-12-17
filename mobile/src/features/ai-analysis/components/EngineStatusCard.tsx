import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';
import type {
  ActiveResponderMode,
  AIEngineStatus,
} from '../types/ai-analysis.types';

const STATUS_BADGE: Record<AIEngineStatus, BadgeVariant> = {
  Ready: 'success',
  Degraded: 'warning',
  Offline: 'critical',
};

const RESPONDER_MODES: ActiveResponderMode[] = [
  'LLM with state validation',
  'LLM without validation',
  'Rule-based responder',
];

interface EngineStatusCardProps {
  status: AIEngineStatus;
  responderMode: ActiveResponderMode;
  onChangeMode: (mode: ActiveResponderMode) => void;
}

export function EngineStatusCard({
  status,
  responderMode,
  onChangeMode,
}: EngineStatusCardProps) {
  return (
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
            style={{ backgroundColor: '#FEF2F2' }}
          >
            <Ionicons
              name="hardware-chip-outline"
              size={20}
              color={colors.brand.primary}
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
              {responderMode}
            </Text>
          </View>
        </View>

        <Badge label={status} variant={STATUS_BADGE[status]} />
      </View>

      <View
        className="mt-3 border-t pt-3"
        style={{ borderTopColor: colors.border.light }}
      >
        <Text
          className="mb-2 text-[11px] font-semibold"
          style={{ color: colors.text.muted }}
        >
          Preview Responder Mode (Demo)
        </Text>
        <View className="flex-row flex-wrap gap-1.5">
          {RESPONDER_MODES.map((mode) => {
            const selected = responderMode === mode;
            return (
              <TouchableOpacity
                key={mode}
                onPress={() => {
                  console.log('[AIAnalysis] Responder mode preview pressed:', mode);
                  onChangeMode(mode);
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
                  {mode}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </Card>
  );
}
