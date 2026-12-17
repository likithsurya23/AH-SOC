import React, { useState } from 'react';
import {
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type TextInputProps,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '@/theme';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

interface InputProps extends TextInputProps {
  label: string;
  leadingIcon: IoniconName;
  trailingIcon?: IoniconName;
  onTrailingPress?: () => void;
  trailingAccessibilityLabel?: string;
  error?: string;
}

export function Input({
  label,
  leadingIcon,
  trailingIcon,
  onTrailingPress,
  trailingAccessibilityLabel,
  error,
  onFocus,
  onBlur,
  ...textInputProps
}: InputProps) {
  const [focused, setFocused] = useState(false);

  const borderColor = error
    ? colors.status.error
    : focused
      ? colors.border.focus
      : colors.border.light;

  const iconColor = error
    ? colors.status.error
    : focused
      ? colors.brand.primary
      : colors.text.muted;

  return (
    <View className="mb-4">
      <Text
        className="mb-2"
        style={{
          fontSize: 14,
          fontWeight: '500',
          color: colors.text.secondary,
        }}
      >
        {label}
      </Text>

      <View
        className="flex-row items-center rounded-xl border px-4"
        style={{
          height: 56,
          borderColor,
          backgroundColor: focused
            ? colors.background.surface
            : colors.background.primary,
        }}
      >
        <Ionicons name={leadingIcon} size={20} color={iconColor} />

        <TextInput
          className="ml-3 flex-1 text-base"
          style={{ color: colors.text.primary }}
          placeholderTextColor={colors.text.muted}
          accessibilityLabel={label}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...textInputProps}
        />

        {trailingIcon && onTrailingPress ? (
          <TouchableOpacity
            onPress={onTrailingPress}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityLabel={trailingAccessibilityLabel}
          >
            <Ionicons name={trailingIcon} size={20} color={colors.text.muted} />
          </TouchableOpacity>
        ) : null}
      </View>

      {error ? (
        <Text
          className="mt-1.5 text-xs font-medium"
          style={{ color: colors.status.error }}
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}
