import React from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { colors, gradients } from '@/theme';

interface NotificationsHeaderProps {
  totalCount: number;
  unreadCount: number;
  onMarkAllRead: () => void;
  onClearAll: () => void;
}

export function NotificationsHeader({
  totalCount,
  unreadCount,
  onMarkAllRead,
  onClearAll,
}: NotificationsHeaderProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  return (
    <View
      className="w-full overflow-hidden"
      style={{
        backgroundColor: colors.brand.primary,
        paddingTop: Math.max(insets.top, 12) + 10,
        paddingBottom: 16,
        paddingHorizontal: 16,
      }}
    >
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg
          width={width}
          height={120}
          viewBox="0 0 400 120"
          preserveAspectRatio="none"
        >
          <Defs>
            <LinearGradient id="ntfGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor={gradients.header[0]} />
              <Stop offset="60%" stopColor={gradients.header[1]} />
              <Stop offset="100%" stopColor={colors.brand.dark} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="400" height="120" fill="url(#ntfGrad)" />
        </Svg>
      </View>

      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center">
          <TouchableOpacity
            onPress={() => {
              console.log('[Notifications] Back button pressed');
              router.back();
            }}
            className="mr-3 h-9 w-9 items-center justify-center rounded-full"
            style={{ backgroundColor: 'rgba(255,255,255,0.18)' }}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons
              name="arrow-back"
              size={19}
              color={colors.text.inverse}
            />
          </TouchableOpacity>
          <View
            className="mr-2.5 h-8 w-8 items-center justify-center rounded-lg border"
            style={{
              backgroundColor: 'rgba(255,255,255,0.16)',
              borderColor: 'rgba(255,255,255,0.28)',
            }}
          >
            <Ionicons
              name="notifications-outline"
              size={16}
              color={colors.text.inverse}
            />
          </View>
          <Text className="text-xl font-bold text-white">Notifications</Text>
        </View>

        <View className="flex-row items-center gap-2">
          <TouchableOpacity
            onPress={onMarkAllRead}
            disabled={unreadCount === 0}
            className="rounded-full px-3 py-1.5"
            style={{
              backgroundColor: 'rgba(255,255,255,0.18)',
              opacity: unreadCount === 0 ? 0.5 : 1,
            }}
            accessibilityRole="button"
          >
            <Text className="text-xs font-bold text-white">Mark read</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={onClearAll}
            disabled={totalCount === 0}
            className="rounded-full px-3 py-1.5"
            style={{
              backgroundColor: 'rgba(255,255,255,0.18)',
              opacity: totalCount === 0 ? 0.5 : 1,
            }}
            accessibilityRole="button"
          >
            <Text className="text-xs font-bold text-white">Clear</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}
