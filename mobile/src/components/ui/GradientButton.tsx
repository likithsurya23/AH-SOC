import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { colors, gradients } from '@/theme';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

interface GradientButtonProps {
  title: string;
  loadingTitle?: string;
  loading?: boolean;
  disabled?: boolean;
  trailingIcon?: IoniconName;
  gradientColors?: readonly [string, string];
  onPress: () => void;
}

export function GradientButton({
  title,
  loadingTitle = 'Please wait...',
  loading = false,
  disabled = false,
  trailingIcon,
  gradientColors = gradients.primary,
  onPress,
}: GradientButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <TouchableOpacity
      activeOpacity={0.88}
      disabled={isDisabled}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      className="w-full overflow-hidden rounded-xl"
      style={{ height: 56, opacity: isDisabled ? 0.72 : 1 }}
    >
      <View className="flex-1 items-center justify-center">
        <Svg
          style={StyleSheet.absoluteFill}
          width="100%"
          height="100%"
          preserveAspectRatio="none"
        >
          <Defs>
            <LinearGradient id="btnGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor={gradientColors[0]} />
              <Stop offset="100%" stopColor={gradientColors[1]} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill="url(#btnGrad)" />
        </Svg>

        <View className="flex-row items-center justify-center px-4">
          {loading ? (
            <ActivityIndicator
              size="small"
              color={colors.text.inverse}
              style={{ marginRight: 8 }}
            />
          ) : null}

          <Text
            className="text-base font-bold tracking-wide"
            style={{ color: colors.text.inverse }}
          >
            {loading ? loadingTitle : title}
          </Text>

          {!loading && trailingIcon ? (
            <Ionicons
              name={trailingIcon}
              size={19}
              color={colors.text.inverse}
              style={{ marginLeft: 8 }}
            />
          ) : null}
        </View>
      </View>
    </TouchableOpacity>
  );
}
