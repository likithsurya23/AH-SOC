import React from 'react';
import { Text, View } from 'react-native';
import Constants from 'expo-constants';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';

export function AppVersionCard() {
  const appVersion = Constants.expoConfig?.version || '1.0.0';

  return (
    <Card
      className="mt-4 flex-row items-center justify-between p-4"
      style={{ borderColor: colors.border.light }}
    >
      <View>
        <Text
          className="text-xs font-semibold"
          style={{ color: colors.text.secondary }}
        >
          Application Version
        </Text>
        <Text className="mt-0.5 text-[11px]" style={{ color: colors.text.muted }}>
          Adaptive AI Honeypot Mobile
        </Text>
      </View>

      <Text
        className="text-sm font-bold"
        style={{ color: colors.text.primary }}
      >
        v{appVersion}
      </Text>
    </Card>
  );
}
