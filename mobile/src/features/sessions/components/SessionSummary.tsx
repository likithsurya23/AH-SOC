import React from 'react';
import { Text, View } from 'react-native';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';
import type { SessionDetail } from '../types/session.types';

interface SessionSummaryProps {
  session: SessionDetail;
}

export function SessionSummary({ session }: SessionSummaryProps) {
  const isActive = session.status === 'Active';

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
        <View>
          <Text
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: colors.text.muted }}
          >
            Session ID
          </Text>
          <Text
            className="mt-0.5 text-lg font-bold"
            style={{ color: colors.text.primary }}
          >
            {session.id}
          </Text>
        </View>

        <Badge
          label={session.status}
          variant={isActive ? 'success' : 'neutral'}
        />
      </View>

      <View
        className="mt-3.5 flex-row flex-wrap justify-between border-t pt-3.5"
        style={{ borderTopColor: colors.border.light }}
      >
        <View className="w-[48%] pb-3">
          <Text className="text-[11px]" style={{ color: colors.text.muted }}>
            Source IP
          </Text>
          <Text
            className="mt-0.5 text-xs font-bold"
            style={{ color: colors.text.primary }}
          >
            {session.sourceIp}
          </Text>
        </View>

        <View className="w-[48%] pb-3">
          <Text className="text-[11px]" style={{ color: colors.text.muted }}>
            Honeypot Service
          </Text>
          <Text
            className="mt-0.5 text-xs font-bold"
            style={{ color: colors.text.primary }}
          >
            {session.serviceName}
          </Text>
        </View>

        <View className="w-[32%]">
          <Text className="text-[11px]" style={{ color: colors.text.muted }}>
            Start Time
          </Text>
          <Text
            className="mt-0.5 text-xs font-bold"
            style={{ color: colors.text.primary }}
          >
            {session.startTime}
          </Text>
        </View>

        <View className="w-[32%]">
          <Text className="text-[11px]" style={{ color: colors.text.muted }}>
            Duration
          </Text>
          <Text
            className="mt-0.5 text-xs font-bold"
            style={{ color: colors.text.primary }}
          >
            {session.duration}
          </Text>
        </View>

        <View className="w-[32%]">
          <Text className="text-[11px]" style={{ color: colors.text.muted }}>
            Interactions
          </Text>
          <Text
            className="mt-0.5 text-xs font-bold"
            style={{ color: colors.text.primary }}
          >
            {session.interactionCount}
          </Text>
        </View>
      </View>
    </Card>
  );
}
