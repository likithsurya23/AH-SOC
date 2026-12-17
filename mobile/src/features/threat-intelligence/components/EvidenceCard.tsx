import React from 'react';
import { Platform, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';
import type { ThreatIndicator } from '../types/threat.types';

const MONO_FONT = Platform.OS === 'ios' ? 'Menlo' : 'monospace';

interface EvidenceCardProps {
  indicator: ThreatIndicator;
}

export function EvidenceCard({ indicator }: EvidenceCardProps) {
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
        Linked Evidence
      </Text>

      <View className="mt-3 flex-row justify-between">
        <View className="w-[48%]">
          <Text className="text-[11px]" style={{ color: colors.text.muted }}>
            Session ID
          </Text>
          <Text
            className="mt-0.5 text-xs font-bold"
            style={{ color: colors.text.primary }}
          >
            {indicator.sessionId}
          </Text>
        </View>

        <View className="w-[48%]">
          <Text className="text-[11px]" style={{ color: colors.text.muted }}>
            Event ID
          </Text>
          <Text
            className="mt-0.5 text-xs font-bold"
            style={{ color: colors.text.primary }}
          >
            {indicator.eventId}
          </Text>
        </View>
      </View>

      <Text
        className="mt-3 text-[11px]"
        style={{ color: colors.text.muted }}
      >
        Captured Interaction
      </Text>
      <View
        className="mt-1.5 rounded-xl p-3"
        style={{ backgroundColor: colors.background.primary }}
      >
        <Text
          selectable
          className="text-xs"
          style={{ color: colors.text.primary, fontFamily: MONO_FONT }}
        >
          {indicator.capturedInteraction}
        </Text>
      </View>

      <TouchableOpacity
        onPress={() => {
          console.log('[IndicatorDetails] Open Session pressed:', indicator.sessionId);
          router.push(`/(protected)/sessions/${indicator.sessionId}`);
        }}
        className="mt-3.5 flex-row items-center justify-between rounded-xl border px-3.5 py-2.5"
        style={{
          borderColor: colors.border.light,
          backgroundColor: colors.background.surface,
        }}
        accessibilityRole="button"
      >
        <View className="flex-row items-center">
          <Ionicons
            name="terminal-outline"
            size={16}
            color={colors.brand.primary}
          />
          <Text
            className="ml-2 text-xs font-bold"
            style={{ color: colors.brand.primary }}
          >
            Open Session {indicator.sessionId}
          </Text>
        </View>
        <Ionicons
          name="chevron-forward"
          size={16}
          color={colors.brand.primary}
        />
      </TouchableOpacity>
    </Card>
  );
}
