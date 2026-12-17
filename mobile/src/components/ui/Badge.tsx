import React from 'react';
import { Text, View } from 'react-native';

export type BadgeVariant =
  | 'critical'
  | 'high'
  | 'medium'
  | 'low'
  | 'success'
  | 'warning'
  | 'info'
  | 'neutral';

const VARIANT_STYLES: Record<
  BadgeVariant,
  { container: string; text: string }
> = {
  critical: { container: 'bg-red-100', text: 'text-red-700' },
  high: { container: 'bg-orange-100', text: 'text-orange-700' },
  medium: { container: 'bg-yellow-100', text: 'text-yellow-700' },
  low: { container: 'bg-green-100', text: 'text-green-700' },
  success: { container: 'bg-green-100', text: 'text-green-700' },
  warning: { container: 'bg-amber-100', text: 'text-amber-700' },
  info: { container: 'bg-blue-100', text: 'text-blue-700' },
  neutral: { container: 'bg-gray-100', text: 'text-gray-600' },
};

interface BadgeProps {
  label: string;
  variant: BadgeVariant;
  className?: string;
}

export function Badge({ label, variant, className = '' }: BadgeProps) {
  const styles = VARIANT_STYLES[variant];

  return (
    <View className={`rounded-full px-2.5 py-1 ${styles.container} ${className}`}>
      <Text className={`text-[11px] font-semibold ${styles.text}`}>
        {label}
      </Text>
    </View>
  );
}
