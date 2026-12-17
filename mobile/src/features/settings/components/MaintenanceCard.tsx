import React from 'react';
import { Alert, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';

interface MaintenanceCardProps {
  onClearCache: () => Promise<void>;
  onResetDefaults: () => Promise<void>;
}

export function MaintenanceCard({
  onClearCache,
  onResetDefaults,
}: MaintenanceCardProps) {
  const handleClearCache = () => {
    Alert.alert(
      'Clear Temporary Cache',
      'Clear temporary application cache? Authentication tokens, saved security records, and server data will not be affected.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear Cache',
          onPress: () => {
            void onClearCache().then(() => {
              Alert.alert(
                'Cache Cleared',
                'Temporary application cache has been cleared.'
              );
            });
          },
        },
      ]
    );
  };

  const handleResetDefaults = () => {
    Alert.alert(
      'Reset Preferences',
      'Reset notification, refresh interval, and time format preferences to their default values?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: () => {
            void onResetDefaults().then(() => {
              Alert.alert(
                'Preferences Reset',
                'Application preferences have been restored to defaults.'
              );
            });
          },
        },
      ]
    );
  };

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
        className="mb-3 text-sm font-bold"
        style={{ color: colors.text.primary }}
      >
        Maintenance
      </Text>

      <TouchableOpacity
        activeOpacity={0.8}
        onPress={handleClearCache}
        className="mb-2.5 flex-row items-center justify-between rounded-xl border px-3.5 py-3"
        style={{
          borderColor: colors.border.light,
          backgroundColor: colors.background.surface,
        }}
        accessibilityRole="button"
      >
        <View className="flex-row items-center">
          <Ionicons
            name="trash-outline"
            size={18}
            color={colors.text.secondary}
          />
          <Text
            className="ml-2.5 text-xs font-semibold"
            style={{ color: colors.text.primary }}
          >
            Clear Temporary Application Cache
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={colors.text.muted} />
      </TouchableOpacity>

      <TouchableOpacity
        activeOpacity={0.8}
        onPress={handleResetDefaults}
        className="flex-row items-center justify-between rounded-xl border px-3.5 py-3"
        style={{
          borderColor: '#FECACA',
          backgroundColor: '#FEF2F2',
        }}
        accessibilityRole="button"
      >
        <View className="flex-row items-center">
          <Ionicons
            name="refresh-circle-outline"
            size={18}
            color={colors.brand.primary}
          />
          <Text
            className="ml-2.5 text-xs font-bold"
            style={{ color: colors.brand.primary }}
          >
            Reset Application Preferences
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
