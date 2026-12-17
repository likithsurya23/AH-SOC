import React from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  Stop,
} from 'react-native-svg';
import { colors, gradients } from '@/theme';

export function AuthHeroHeader() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const headerHeight = Math.min(Math.max(Math.round(height * 0.37), 275), 350);

  return (
    <View
      className="w-full"
      style={{
        minHeight: headerHeight,
        paddingTop: Math.max(insets.top, 12) + 14,
        paddingBottom: 56,
        paddingHorizontal: 24,
        alignItems: 'center',
        justifyContent: 'flex-start',
      }}
    >
      <View
        style={[
          StyleSheet.absoluteFill,
          { height: headerHeight + 24 },
        ]}
        pointerEvents="none"
      >
        <Svg
          width={width}
          height={headerHeight + 24}
          viewBox="0 0 400 340"
          preserveAspectRatio="none"
        >
          <Defs>
            <LinearGradient id="heroGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor={gradients.header[0]} />
              <Stop offset="58%" stopColor={gradients.header[1]} />
              <Stop offset="100%" stopColor={colors.brand.dark} />
            </LinearGradient>
            <LinearGradient id="waveGrad1" x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor={colors.brand.bright} stopOpacity="0.45" />
              <Stop offset="100%" stopColor="#9E0E14" stopOpacity="0.55" />
            </LinearGradient>
            <LinearGradient id="waveGrad2" x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor="#8F0C11" stopOpacity="0.5" />
              <Stop offset="100%" stopColor={colors.brand.primary} stopOpacity="0.4" />
            </LinearGradient>
          </Defs>

          {/* Curved bottom red header backdrop */}
          <Path
            d="M0 0 H400 V308 Q200 272 0 308 Z"
            fill="url(#heroGrad)"
          />

          {/* Flowing layered waves */}
          <Path
            d="M0 218 Q110 185 215 220 T400 205 V308 Q200 272 0 308 Z"
            fill="url(#waveGrad1)"
          />
          <Path
            d="M0 250 Q140 282 260 242 T400 260 V308 Q200 272 0 308 Z"
            fill="url(#waveGrad2)"
          />

          {/* Subtle radar circles */}
          <Circle
            cx="200"
            cy="92"
            r="52"
            stroke="rgba(255,255,255,0.14)"
            strokeWidth="1"
            fill="none"
          />
          <Circle
            cx="200"
            cy="92"
            r="92"
            stroke="rgba(255,255,255,0.10)"
            strokeWidth="1"
            strokeDasharray="4 6"
            fill="none"
          />
          <Circle
            cx="200"
            cy="92"
            r="136"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="1"
            fill="none"
          />

          {/* Subtle network lines & nodes */}
          <Line
            x1="56"
            y1="46"
            x2="132"
            y2="82"
            stroke="rgba(255,255,255,0.16)"
            strokeWidth="1"
          />
          <Line
            x1="132"
            y1="82"
            x2="82"
            y2="144"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="1"
          />
          <Line
            x1="268"
            y1="80"
            x2="344"
            y2="46"
            stroke="rgba(255,255,255,0.16)"
            strokeWidth="1"
          />
          <Line
            x1="268"
            y1="80"
            x2="320"
            y2="144"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="1"
          />

          <Circle cx="56" cy="46" r="3" fill="rgba(255,255,255,0.88)" />
          <Circle cx="132" cy="82" r="2.5" fill="rgba(255,255,255,0.48)" />
          <Circle cx="82" cy="144" r="3" fill="rgba(255,255,255,0.88)" />
          <Circle cx="344" cy="46" r="3" fill="rgba(255,255,255,0.88)" />
          <Circle cx="268" cy="80" r="2.5" fill="rgba(255,255,255,0.48)" />
          <Circle cx="320" cy="144" r="3" fill="rgba(255,255,255,0.88)" />
        </Svg>
      </View>

      {/* Shield Emblem */}
      <View className="mb-3 items-center justify-center">
        <Svg width={80} height={86} viewBox="0 0 72 78">
          <Path
            d="M36 4 L64 14 V36 C64 54 51 67 36 74 C21 67 8 54 8 36 V14 L36 4 Z"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2.5"
          />
          <Path
            d="M36 10 L58 18 V36 C58 50.5 47.5 61.5 36 67.5 C24.5 61.5 14 50.5 14 36 V18 L36 10 Z"
            fill="#FFFFFF"
          />
          <Path
            d="M36 23 L47 29.5 V42.5 L36 49 L25 42.5 V29.5 Z"
            fill="none"
            stroke={colors.brand.primary}
            strokeWidth="2"
          />
          <Line
            x1="36"
            y1="23"
            x2="36"
            y2="36"
            stroke={colors.brand.primary}
            strokeWidth="1.8"
          />
          <Line
            x1="47"
            y1="42.5"
            x2="36"
            y2="36"
            stroke={colors.brand.primary}
            strokeWidth="1.8"
          />
          <Line
            x1="25"
            y1="42.5"
            x2="36"
            y2="36"
            stroke={colors.brand.primary}
            strokeWidth="1.8"
          />
          <Circle cx="36" cy="23" r="3" fill={colors.brand.primary} />
          <Circle cx="47" cy="29.5" r="2.6" fill={colors.brand.primary} />
          <Circle cx="47" cy="42.5" r="2.6" fill={colors.brand.primary} />
          <Circle cx="36" cy="49" r="3" fill={colors.brand.primary} />
          <Circle cx="25" cy="42.5" r="2.6" fill={colors.brand.primary} />
          <Circle cx="25" cy="29.5" r="2.6" fill={colors.brand.primary} />
          <Circle cx="36" cy="36" r="3.2" fill={colors.brand.dark} />
        </Svg>
      </View>

      {/* Brand Typography */}
      <Text
        className="text-center text-white"
        style={{
          fontSize: 27,
          fontWeight: '800',
          letterSpacing: 2.8,
          lineHeight: 33,
        }}
      >
        ADAPTIVE AI
      </Text>

      <Text
        className="mt-1 text-center uppercase"
        style={{
          fontSize: 11,
          fontWeight: '700',
          letterSpacing: 1.7,
          color: 'rgba(255, 255, 255, 0.94)',
        }}
      >
        HONEYPOT & DECEPTION NETWORK
      </Text>

      <Text
        className="mt-1.5 text-center"
        style={{
          fontSize: 13.5,
          fontStyle: 'italic',
          fontWeight: '500',
          color: 'rgba(255, 255, 255, 0.92)',
        }}
      >
        Observe. Adapt. Protect.
      </Text>
    </View>
  );
}
