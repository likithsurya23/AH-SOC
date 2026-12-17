import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme';

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = 'Unable to load data',
  message,
  onRetry,
}: ErrorStateProps) {
  return (
    <View className="items-center justify-center px-4 py-8">
      <View
        className="mb-3 h-11 w-11 items-center justify-center rounded-full"
        style={{ backgroundColor: '#FEF2F2' }}
      >
        <Ionicons
          name="alert-circle-outline"
          size={22}
          color={colors.status.error}
        />
      </View>
      <Text
        className="text-center text-sm font-semibold"
        style={{ color: colors.text.primary }}
      >
        {title}
      </Text>
      <Text
        className="mt-1 text-center text-xs"
        style={{ color: colors.text.muted }}
      >
        {message}
      </Text>
      {onRetry ? (
        <TouchableOpacity
          onPress={onRetry}
          className="mt-4 rounded-xl px-4 py-2"
          style={{ backgroundColor: colors.brand.primary }}
          accessibilityRole="button"
        >
          <Text className="text-xs font-semibold text-white">Try again</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}
