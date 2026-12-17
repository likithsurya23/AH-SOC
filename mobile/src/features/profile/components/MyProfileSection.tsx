import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import type { AuthUser } from '@/features/auth';
import { colors } from '@/theme';

export function getUserInitials(name?: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface MyProfileSectionProps {
  user: AuthUser | null;
}

export function MyProfileSection({ user }: MyProfileSectionProps) {
  const initials = getUserInitials(user?.name);
  const roleDisplay = user?.role?.trim() || 'Administrator';

  return (
    <View>
      <Card
        className="overflow-hidden p-0"
        style={{
          borderColor: colors.border.light,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.05,
          shadowRadius: 10,
          elevation: 3,
        }}
      >
        <View
          className="items-center px-5 py-6"
          style={{ backgroundColor: colors.brand.primary }}
        >
          <View
            className="h-20 w-20 items-center justify-center rounded-full border-2"
            style={{
              backgroundColor: 'rgba(255,255,255,0.18)',
              borderColor: 'rgba(255,255,255,0.45)',
            }}
          >
            <Text className="text-2xl font-extrabold text-white">
              {initials}
            </Text>
          </View>

          <Text className="mt-3 text-lg font-bold text-white">
            {user?.name || 'Not available'}
          </Text>
          <Text
            className="mt-0.5 text-xs"
            style={{ color: 'rgba(255,255,255,0.88)' }}
          >
            {user?.email || 'Not available'}
          </Text>
          <View className="mt-2.5">
            <Badge label={roleDisplay.toUpperCase()} variant="neutral" />
          </View>
        </View>

        <View className="p-4">
          {[
            { label: 'Full Name', value: user?.name || 'Not available' },
            { label: 'Email Address', value: user?.email || 'Not available' },
            { label: 'Account Role', value: roleDisplay },
            { label: 'Account ID', value: user?.id || 'Not available' },
          ].map((row, idx, arr) => (
            <View
              key={row.label}
              className={`py-2.5 ${idx < arr.length - 1 ? 'border-b' : ''}`}
              style={
                idx < arr.length - 1
                  ? { borderBottomColor: colors.border.light }
                  : undefined
              }
            >
              <Text
                className="text-[11px] font-semibold uppercase"
                style={{ color: colors.text.muted }}
              >
                {row.label}
              </Text>
              <Text
                className="mt-0.5 text-sm font-semibold"
                style={{ color: colors.text.primary }}
              >
                {row.value}
              </Text>
            </View>
          ))}
        </View>
      </Card>

      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => {
          console.log('[Profile] Navigate to Account Security');
          router.push('/(protected)/more/security');
        }}
        className="mt-4"
        accessibilityRole="button"
      >
        <Card
          className="flex-row items-center justify-between p-4"
          style={{ borderColor: colors.border.light }}
        >
          <View className="flex-row items-center">
            <View
              className="mr-3 h-10 w-10 items-center justify-center rounded-xl"
              style={{ backgroundColor: '#FEF2F2' }}
            >
              <Ionicons
                name="shield-checkmark-outline"
                size={20}
                color={colors.brand.primary}
              />
            </View>
            <View>
              <Text
                className="text-sm font-bold"
                style={{ color: colors.text.primary }}
              >
                Account Security
              </Text>
              <Text
                className="mt-0.5 text-xs"
                style={{ color: colors.text.muted }}
              >
                Password management and session token status
              </Text>
            </View>
          </View>
          <Ionicons
            name="chevron-forward"
            size={18}
            color={colors.text.muted}
          />
        </Card>
      </TouchableOpacity>
    </View>
  );
}
