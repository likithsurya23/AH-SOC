import React from 'react';
import { Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';
import type { NotificationPreferences } from '../types/settings.types';

interface NotificationPrefsCardProps {
  preferences: NotificationPreferences;
  onToggle: (key: keyof NotificationPreferences, value: boolean) => void;
}

export function NotificationPrefsCard({
  preferences,
  onToggle,
}: NotificationPrefsCardProps) {
  const items: {
    key: keyof NotificationPreferences;
    title: string;
    subtitle: string;
    icon: React.ComponentProps<typeof Ionicons>['name'];
  }[] = [
    {
      key: 'threatIntelligence',
      title: 'Threat Intelligence',
      subtitle: 'Candidate IOCs awaiting administrator review',
      icon: 'shield-half-outline',
    },
    {
      key: 'decoyOutages',
      title: 'Decoy Outages',
      subtitle: 'Service degradation, offline, and recovery notices',
      icon: 'server-outline',
    },
    {
      key: 'aiResponderAlerts',
      title: 'AI Responder Alerts',
      subtitle: 'Validation fallbacks and engine latency warnings',
      icon: 'hardware-chip-outline',
    },
  ];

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
      <Text
        className="text-sm font-bold"
        style={{ color: colors.text.primary }}
      >
        Notification Preferences
      </Text>

      <View
        className="mb-2 mt-2.5 rounded-xl border px-3 py-2"
        style={{
          backgroundColor: '#FFFBEB',
          borderColor: '#FDE68A',
        }}
      >
        <Text className="text-[11px] font-medium" style={{ color: '#92400E' }}>
          Preferences are saved locally. Remote push delivery is disabled until
          Expo Push integration is connected.
        </Text>
      </View>

      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <View
            key={item.key}
            className={`flex-row items-center justify-between py-3 ${
              isLast ? '' : 'border-b'
            }`}
            style={
              isLast ? undefined : { borderBottomColor: colors.border.light }
            }
          >
            <View className="flex-1 flex-row items-center pr-3">
              <View
                className="mr-3 h-9 w-9 items-center justify-center rounded-xl"
                style={{ backgroundColor: colors.background.primary }}
              >
                <Ionicons
                  name={item.icon}
                  size={18}
                  color={colors.brand.primary}
                />
              </View>
              <View className="flex-1">
                <Text
                  className="text-sm font-semibold"
                  style={{ color: colors.text.primary }}
                >
                  {item.title}
                </Text>
                <Text
                  className="mt-0.5 text-xs"
                  style={{ color: colors.text.muted }}
                >
                  {item.subtitle}
                </Text>
              </View>
            </View>

            <Switch
              value={preferences[item.key]}
              onValueChange={(val) => onToggle(item.key, val)}
              trackColor={{
                false: colors.border.default,
                true: colors.brand.primary,
              }}
              thumbColor={colors.background.surface}
            />
          </View>
        );
      })}
    </Card>
  );
}
