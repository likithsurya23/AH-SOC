import React from 'react';
import { Text, View } from 'react-native';
import { colors } from '@/theme';
import type { ConnectionState } from '../types/monitoring.types';

const CONNECTION_META: Record<
  ConnectionState,
  { label: string; dotColor: string; bgColor: string; textColor: string }
> = {
  connected: {
    label: 'Live Stream Connected (Demo)',
    dotColor: colors.status.success,
    bgColor: '#F0FDF4',
    textColor: '#15803D',
  },
  connecting: {
    label: 'Connecting to Telemetry Stream...',
    dotColor: colors.status.info,
    bgColor: '#EFF6FF',
    textColor: '#1D4ED8',
  },
  offline: {
    label: 'Telemetry Stream Offline',
    dotColor: colors.status.error,
    bgColor: '#FEF2F2',
    textColor: '#B91C1C',
  },
};

interface ConnectionStatusProps {
  state: ConnectionState;
}

export function ConnectionStatus({ state }: ConnectionStatusProps) {
  const meta = CONNECTION_META[state];

  return (
    <View
      className="flex-row items-center rounded-xl border px-3.5 py-2.5"
      style={{
        backgroundColor: meta.bgColor,
        borderColor: colors.border.light,
      }}
    >
      <View
        className="mr-2.5 h-2.5 w-2.5 rounded-full"
        style={{ backgroundColor: meta.dotColor }}
      />
      <Text
        className="text-xs font-semibold"
        style={{ color: meta.textColor }}
      >
        {meta.label}
      </Text>
    </View>
  );
}
