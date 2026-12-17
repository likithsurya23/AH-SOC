import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { ErrorState } from '@/components/feedback/ErrorState';
import { Card } from '@/components/ui/Card';
import { ENV } from '@/config/env';
import { useAuth } from '@/features/auth';
import { NotificationPrefsCard, useAppSettings } from '@/features/settings';
import { getAuthToken } from '@/services/storage/secure-storage';
import { colors, gradients } from '@/theme';
import { AccountSecuritySection } from '../components/AccountSecuritySection';
import { ResponderConfigSection } from '../components/AdminSections';
import { MyProfileSection } from '../components/MyProfileSection';
import type {
  IoniconName,
  MoreSectionSlug,
} from '../types/profile.types';

const SECTION_ICONS: Record<MoreSectionSlug, IoniconName> = {
  profile: 'person-outline',
  security: 'shield-checkmark-outline',
  decoys: 'server-outline',
  responder: 'hardware-chip-outline',
  audit: 'document-text-outline',
  notifications: 'notifications-outline',
  settings: 'options-outline',
  about: 'information-circle-outline',
};

const SECTION_TITLES: Record<MoreSectionSlug, string> = {
  profile: 'My Profile',
  security: 'Account Security',
  decoys: 'Decoy Management',
  responder: 'Responder Configuration',
  audit: 'Audit Logs',
  notifications: 'Notifications',
  settings: 'Application Settings',
  about: 'About Application',
};

interface MoreDetailScreenProps {
  section: string;
}

export function MoreDetailScreen({ section }: MoreDetailScreenProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { user } = useAuth();

  const [hasStoredToken, setHasStoredToken] = useState<boolean | null>(null);
  const { settings, setNotificationPref } = useAppSettings();

  useEffect(() => {
    if (section === 'security') {
      void getAuthToken().then((token) => setHasStoredToken(Boolean(token)));
    }
  }, [section]);

  const slug = section as MoreSectionSlug;
  const title = SECTION_TITLES[slug] || 'Details';
  const isValidSection = slug in SECTION_TITLES;

  return (
    <KeyboardAvoidingView
      className="flex-1"
      style={{ backgroundColor: colors.background.primary }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar style="light" />

      <View
        className="w-full overflow-hidden"
        style={{
          backgroundColor: colors.brand.primary,
          paddingTop: Math.max(insets.top, 12) + 10,
          paddingBottom: 16,
          paddingHorizontal: 16,
        }}
      >
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Svg
            width={width}
            height={120}
            viewBox="0 0 400 120"
            preserveAspectRatio="none"
          >
            <Defs>
              <LinearGradient id="mdGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor={gradients.header[0]} />
                <Stop offset="60%" stopColor={gradients.header[1]} />
                <Stop offset="100%" stopColor={colors.brand.dark} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="400" height="120" fill="url(#mdGrad)" />
          </Svg>
        </View>

        <View className="flex-row items-center">
          <TouchableOpacity
            onPress={() => {
              console.log('[MoreDetail] Back button pressed');
              router.back();
            }}
            className="mr-3 h-9 w-9 items-center justify-center rounded-full"
            style={{ backgroundColor: 'rgba(255,255,255,0.18)' }}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons
              name="arrow-back"
              size={19}
              color={colors.text.inverse}
            />
          </TouchableOpacity>
          <View
            className="mr-2.5 h-8 w-8 items-center justify-center rounded-lg border"
            style={{
              backgroundColor: 'rgba(255,255,255,0.16)',
              borderColor: 'rgba(255,255,255,0.28)',
            }}
          >
            <Ionicons
              name={SECTION_ICONS[slug] || 'options-outline'}
              size={16}
              color={colors.text.inverse}
            />
          </View>
          <Text className="text-xl font-bold text-white">{title}</Text>
        </View>
      </View>

      <ScrollView
        className="flex-1"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 16,
          paddingBottom: Math.max(insets.bottom, 16) + 20,
        }}
      >
        {!isValidSection ? (
          <ErrorState
            message="The requested section does not exist."
            onRetry={() => router.back()}
          />
        ) : slug === 'profile' ? (
          <MyProfileSection user={user} />
        ) : slug === 'security' ? (
          <AccountSecuritySection hasStoredToken={hasStoredToken} />
        ) : slug === 'responder' ? (
          <ResponderConfigSection />
        ) : slug === 'notifications' ? (
          <NotificationPrefsCard
            preferences={settings.notifications}
            onToggle={setNotificationPref}
          />
        ) : slug === 'settings' ? (
          <Card className="p-4" style={{ borderColor: colors.border.light }}>
            <Text
              className="text-[11px] font-semibold uppercase"
              style={{ color: colors.text.muted }}
            >
              Configured API Base URL
            </Text>
            <Text
              selectable
              className="mt-1 text-xs font-bold"
              style={{ color: colors.text.primary }}
            >
              {ENV.API_URL}
            </Text>
            <Text
              className="mt-3 text-xs"
              style={{ color: colors.text.muted }}
            >
              Override with EXPO_PUBLIC_API_URL in mobile/.env if targeting a
              custom backend host.
            </Text>
          </Card>
        ) : (
          <Card className="p-4" style={{ borderColor: colors.border.light }}>
            <Text
              className="text-base font-bold"
              style={{ color: colors.text.primary }}
            >
              Adaptive AI Honeypot & Deception Network
            </Text>
            <Text
              className="mt-1.5 text-xs leading-5"
              style={{ color: colors.text.secondary }}
            >
              M.Tech mobile SOC client for decoy telemetry monitoring, AI
              responder evaluation, and administrator-reviewed threat intelligence.
            </Text>
            <Text
              className="mt-3 text-xs font-semibold"
              style={{ color: colors.text.muted }}
            >
              Version 1.0.0
            </Text>
          </Card>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
