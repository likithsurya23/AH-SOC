import React from 'react';
import { Text, View } from 'react-native';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import type { AuthUser } from '@/features/auth';
import { colors } from '@/theme';
import { getUserInitials } from './MyProfileSection';

interface ProfileCardProps {
  user: AuthUser | null;
}

export function ProfileCard({ user }: ProfileCardProps) {
  return (
    <Card
      className="p-4"
      style={{
        borderColor: colors.border.light,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 8,
        elevation: 2,
      }}
    >
      <View className="flex-row items-center">
        <View
          className="h-14 w-14 items-center justify-center rounded-full border"
          style={{
            backgroundColor: '#FEF2F2',
            borderColor: '#FECACA',
          }}
        >
          <Text
            className="text-lg font-extrabold"
            style={{ color: colors.brand.primary }}
          >
            {getUserInitials(user?.name)}
          </Text>
        </View>

        <View className="ml-3.5 flex-1">
          <Text
            className="text-base font-bold"
            style={{ color: colors.text.primary }}
            numberOfLines={1}
          >
            {user?.name || 'Administrator'}
          </Text>
          <Text
            className="mt-0.5 text-xs"
            style={{ color: colors.text.muted }}
            numberOfLines={1}
          >
            {user?.email || 'Not available'}
          </Text>
          <View className="mt-2 self-start">
            <Badge label="ADMINISTRATOR" variant="critical" />
          </View>
        </View>
      </View>
    </Card>
  );
}
