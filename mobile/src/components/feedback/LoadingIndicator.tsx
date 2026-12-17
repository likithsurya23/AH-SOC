import React from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { colors } from '@/theme';

interface LoadingIndicatorProps {
  message?: string;
  compact?: boolean;
}

export function LoadingIndicator({
  message = 'Loading...',
  compact = false,
}: LoadingIndicatorProps) {
  return (
    <View
      className={`items-center justify-center ${compact ? 'py-6' : 'py-12'}`}
      accessibilityRole="progressbar"
    >
      <ActivityIndicator size="large" color={colors.brand.primary} />
      {message ? (
        <Text
          className="mt-3 text-xs font-medium"
          style={{ color: colors.text.muted }}
        >
          {message}
        </Text>
      ) : null}
    </View>
  );
}
