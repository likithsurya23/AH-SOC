import React from 'react';
import { ScrollView, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '@/theme';
import { AppVersionCard } from '../components/AppVersionCard';
import { DataDisplayPrefsCard } from '../components/DataDisplayPrefsCard';
import { MaintenanceCard } from '../components/MaintenanceCard';
import { NotificationPrefsCard } from '../components/NotificationPrefsCard';
import { SettingsHeader } from '../components/SettingsHeader';
import { useAppSettings } from '../hooks/useAppSettings';

export function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const {
    settings,
    setNotificationPref,
    setRefreshInterval,
    setTimeFormat,
    clearCache,
    resetDefaults,
  } = useAppSettings();

  return (
    <View
      className="flex-1"
      style={{ backgroundColor: colors.background.primary }}
    >
      <StatusBar style="light" />
      <SettingsHeader />

      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 16,
          paddingBottom: Math.max(insets.bottom, 16) + 20,
        }}
      >
        <NotificationPrefsCard
          preferences={settings.notifications}
          onToggle={setNotificationPref}
        />

        <DataDisplayPrefsCard
          refreshIntervalSeconds={settings.refreshIntervalSeconds}
          timeFormat={settings.timeFormat}
          onChangeRefreshInterval={setRefreshInterval}
          onChangeTimeFormat={setTimeFormat}
        />

        <MaintenanceCard
          onClearCache={clearCache}
          onResetDefaults={resetDefaults}
        />

        <AppVersionCard />
      </ScrollView>
    </View>
  );
}
