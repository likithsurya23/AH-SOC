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
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  Rect,
  Stop,
} from 'react-native-svg';
import { colors, gradients } from '@/theme';

interface DashboardHeaderProps {
  userName?: string;
  unreadNotifications: number;
}

export function DashboardHeader({
  userName,
  unreadNotifications,
}: DashboardHeaderProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const displayName = userName?.trim() || 'Administrator';

  return (
    <View
      className="w-full overflow-hidden"
      style={{
        backgroundColor: colors.brand.primary,
        paddingTop: Math.max(insets.top, 12) + 12,
        paddingBottom: 38,
        paddingHorizontal: 20,
      }}
    >
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg
          width={width}
          height={180}
          viewBox="0 0 400 180"
          preserveAspectRatio="none"
        >
          <Defs>
            <LinearGradient id="dashGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor={gradients.header[0]} />
              <Stop offset="58%" stopColor={gradients.header[1]} />
              <Stop offset="100%" stopColor={colors.brand.dark} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="400" height="180" fill="url(#dashGrad)" />
          <Circle
            cx="340"
            cy="40"
            r="64"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="1"
            fill="none"
          />
          <Circle
            cx="340"
            cy="40"
            r="102"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="1"
            strokeDasharray="4 6"
            fill="none"
          />
        </Svg>
      </View>

      <View className="flex-row items-center justify-between">
        <View className="flex-1 flex-row items-center pr-3">
          <View
            className="mr-3 h-11 w-11 items-center justify-center rounded-xl border"
            style={{
              backgroundColor: 'rgba(255,255,255,0.16)',
              borderColor: 'rgba(255,255,255,0.3)',
            }}
          >
            <Svg width={24} height={26} viewBox="0 0 72 78">
              <Path
                d="M36 6 L62 15 V36 C62 52 50 65 36 71 C22 65 10 52 10 36 V15 L36 6 Z"
                fill="#FFFFFF"
              />
              <Circle cx="36" cy="36" r="8" fill={colors.brand.primary} />
            </Svg>
          </View>

          <View className="flex-1">
            <Text
              className="text-[11px] font-bold uppercase tracking-widest"
              style={{ color: 'rgba(255,255,255,0.88)' }}
            >
              ADAPTIVE AI · SOC
            </Text>
            <Text
              className="mt-0.5 text-xl font-bold text-white"
              numberOfLines={1}
            >
              Welcome, {displayName}
            </Text>
          </View>
        </View>

        <View className="flex-row items-center">
          <TouchableOpacity
            onPress={() => {
              console.log('[Dashboard] Notifications bell pressed -> Notifications Center');
              router.push('/(protected)/notifications');
            }}
            accessibilityRole="button"
            accessibilityLabel="Notifications"
            className="relative mr-2.5 h-10 w-10 items-center justify-center rounded-full"
            style={{ backgroundColor: 'rgba(255,255,255,0.16)' }}
          >
            <Ionicons
              name="notifications-outline"
              size={20}
              color={colors.text.inverse}
            />
            {unreadNotifications > 0 ? (
              <View
                className="absolute -right-0.5 -top-0.5 min-w-[18px] items-center justify-center rounded-full px-1"
                style={{ backgroundColor: colors.text.primary, height: 18 }}
              >
                <Text className="text-[10px] font-bold text-white">
                  {unreadNotifications}
                </Text>
              </View>
            ) : null}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              console.log('[Dashboard] Profile avatar pressed -> More');
              router.push('/(protected)/(tabs)/more');
            }}
            accessibilityRole="button"
            accessibilityLabel="Open profile"
            className="h-10 w-10 items-center justify-center rounded-full border"
            style={{
              backgroundColor: 'rgba(255,255,255,0.2)',
              borderColor: 'rgba(255,255,255,0.35)',
            }}
          >
            <Ionicons name="person" size={19} color={colors.text.inverse} />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}
