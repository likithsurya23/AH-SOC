import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme';

interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
}

export function EmptyState({
  title,
  description,
  icon = 'analytics-outline',
}: EmptyStateProps) {
  return (
    <View className="items-center justify-center px-4 py-8">
      <View
        className="mb-3 h-11 w-11 items-center justify-center rounded-full"
        style={{ backgroundColor: colors.background.primary }}
      >
        <Ionicons name={icon} size={22} color={colors.text.muted} />
      </View>
      <Text
        className="text-center text-sm font-semibold"
        style={{ color: colors.text.primary }}
      >
        {title}
      </Text>
      {description ? (
        <Text
          className="mt-1 text-center text-xs"
          style={{ color: colors.text.muted }}
        >
          {description}
        </Text>
      ) : null}
    </View>
  );
}
