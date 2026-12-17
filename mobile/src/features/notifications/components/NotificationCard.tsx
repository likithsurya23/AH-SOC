import React, { type ComponentProps } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';
import type {
  AppNotification,
  NotificationCategory,
} from '../types/notification.types';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

const CATEGORY_META: Record<
  NotificationCategory,
  { icon: IoniconName; iconColor: string; bgColor: string }
> = {
  ioc: {
    icon: 'shield-half-outline',
    iconColor: '#D97706',
    bgColor: '#FFFBEB',
  },
  decoy: {
    icon: 'server-outline',
    iconColor: '#D71920',
    bgColor: '#FEF2F2',
  },
  ai: {
    icon: 'hardware-chip-outline',
    iconColor: '#7C3AED',
    bgColor: '#F5F3FF',
  },
  system: {
    icon: 'notifications-outline',
    iconColor: '#2563EB',
    bgColor: '#EFF6FF',
  },
};

interface NotificationCardProps {
  notification: AppNotification;
  onPress: () => void;
}

export function NotificationCard({
  notification,
  onPress,
}: NotificationCardProps) {
  const meta = CATEGORY_META[notification.category];
  const isUnread = !notification.read;

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      className="mb-3"
      accessibilityRole="button"
    >
      <Card
        className="p-4"
        style={{
          borderColor: isUnread ? '#FECACA' : colors.border.light,
          backgroundColor: isUnread
            ? '#FFFDFD'
            : colors.background.surface,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.04,
          shadowRadius: 8,
          elevation: 2,
        }}
      >
        <View className="flex-row items-start">
          <View
            className="mr-3 h-10 w-10 items-center justify-center rounded-xl"
            style={{ backgroundColor: meta.bgColor }}
          >
            <Ionicons name={meta.icon} size={20} color={meta.iconColor} />
          </View>

          <View className="flex-1 pr-2">
            <View className="flex-row items-center justify-between">
              <Text
                className="flex-1 text-sm font-bold"
                style={{ color: colors.text.primary }}
                numberOfLines={1}
              >
                {notification.title}
              </Text>
              {isUnread ? (
                <View
                  className="ml-2 h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: colors.brand.primary }}
                />
              ) : null}
            </View>

            <Text
              className="mt-1 text-xs leading-5"
              style={{ color: colors.text.secondary }}
            >
              {notification.description}
            </Text>

            <Text
              className="mt-2 text-[11px]"
              style={{ color: colors.text.muted }}
            >
              {notification.timestamp}
            </Text>
          </View>

          <Ionicons
            name="chevron-forward"
            size={16}
            color={colors.text.muted}
            style={{ marginTop: 10 }}
          />
        </View>
      </Card>
    </TouchableOpacity>
  );
}
