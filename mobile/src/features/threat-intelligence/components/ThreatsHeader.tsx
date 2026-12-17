import React from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { colors, gradients } from '@/theme';

export function ThreatsHeader() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  return (
    <View
      className="w-full overflow-hidden"
      style={{
        backgroundColor: colors.brand.primary,
        paddingTop: Math.max(insets.top, 12) + 12,
        paddingBottom: 18,
        paddingHorizontal: 20,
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
            <LinearGradient id="thrGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor={gradients.header[0]} />
              <Stop offset="60%" stopColor={gradients.header[1]} />
              <Stop offset="100%" stopColor={colors.brand.dark} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="400" height="120" fill="url(#thrGrad)" />
        </Svg>
      </View>

      <View className="flex-row items-center">
        <View
          className="mr-3 h-10 w-10 items-center justify-center rounded-xl border"
          style={{
            backgroundColor: 'rgba(255,255,255,0.16)',
            borderColor: 'rgba(255,255,255,0.3)',
          }}
        >
          <Ionicons
            name="shield-checkmark-outline"
            size={20}
            color={colors.text.inverse}
          />
        </View>
        <Text className="text-2xl font-bold text-white">
          Threat Intelligence
        </Text>
      </View>
    </View>
  );
}
