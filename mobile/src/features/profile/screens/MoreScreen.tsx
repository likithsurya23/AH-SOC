import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { logoutUser, useAuth } from '@/features/auth';
import { colors } from '@/theme';
import { MenuSectionCard } from '../components/MenuSectionCard';
import { MoreHeader } from '../components/MoreHeader';
import { ProfileCard } from '../components/ProfileCard';
import type { MenuItem, MoreSectionSlug } from '../types/profile.types';

const ACCOUNT_ITEMS: MenuItem[] = [
  {
    id: 'profile',
    title: 'My Profile',
    subtitle: 'View authenticated account details',
    icon: 'person-outline',
  },
  {
    id: 'security',
    title: 'Account Security',
    subtitle: 'Session token and authentication status',
    icon: 'shield-checkmark-outline',
  },
];

const ADMIN_ITEMS: MenuItem[] = [
  {
    id: 'decoys',
    title: 'Decoy Management',
    subtitle: 'Inspect SSH, HTTP, and Database decoys',
    icon: 'server-outline',
  },
  {
    id: 'responder',
    title: 'Responder Configuration',
    subtitle: 'Rule-based and LLM validation modes',
    icon: 'hardware-chip-outline',
  },
  {
    id: 'audit',
    title: 'Audit Logs',
    subtitle: 'Recent operator and system actions',
    icon: 'document-text-outline',
  },
];

const PREFERENCE_ITEMS: MenuItem[] = [
  {
    id: 'notifications',
    title: 'Notifications',
    subtitle: 'Alerts, outages, and IOC review notices',
    icon: 'notifications-outline',
  },
  {
    id: 'settings',
    title: 'Application Settings',
    subtitle: 'API endpoint and runtime configuration',
    icon: 'options-outline',
  },
];

const INFO_ITEMS: MenuItem[] = [
  {
    id: 'about',
    title: 'About Application',
    subtitle: 'Version, architecture, and project details',
    icon: 'information-circle-outline',
  },
];

export function MoreScreen() {
  const { user, logout } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  const handleNavigate = (slug: MoreSectionSlug) => {
    console.log('[More] Menu item pressed:', slug);
    if (slug === 'decoys') {
      router.push('/(protected)/decoys');
      return;
    }
    if (slug === 'audit') {
      router.push('/(protected)/audit-logs');
      return;
    }
    if (slug === 'settings') {
      router.push('/(protected)/settings');
      return;
    }
    router.push(`/(protected)/more/${slug}`);
  };

  const performSignOut = async () => {
    if (signingOut) return;
    try {
      setSigningOut(true);
      console.log('[More] Clearing stored auth token');
      await logoutUser();
      console.log('[More] Token cleared, updating AuthProvider state');
      logout();
    } catch {
      console.log('[More] Sign out error while clearing token');
      Alert.alert('Sign Out Error', 'Unable to clear stored session token.');
    } finally {
      setSigningOut(false);
    }
  };

  const handleLogout = () => {
    console.log('[More] Sign Out button pressed');
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      {
        text: 'Cancel',
        style: 'cancel',
        onPress: () => console.log('[More] Sign Out cancelled'),
      },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: () => {
          console.log('[More] Sign Out confirmed');
          void performSignOut();
        },
      },
    ]);
  };

  return (
    <View
      className="flex-1"
      style={{ backgroundColor: colors.background.primary }}
    >
      <StatusBar style="light" />
      <MoreHeader />

      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: 16,
          paddingBottom: 32,
        }}
      >
        <ProfileCard user={user} />

        <MenuSectionCard
          title="Account"
          items={ACCOUNT_ITEMS}
          onSelect={handleNavigate}
        />

        <MenuSectionCard
          title="Administration"
          items={ADMIN_ITEMS}
          onSelect={handleNavigate}
        />

        <MenuSectionCard
          title="Preferences"
          items={PREFERENCE_ITEMS}
          onSelect={handleNavigate}
        />

        <MenuSectionCard
          title="Information"
          items={INFO_ITEMS}
          onSelect={handleNavigate}
        />

        <TouchableOpacity
          activeOpacity={0.85}
          disabled={signingOut}
          onPress={handleLogout}
          className="mt-6 h-14 flex-row items-center justify-center rounded-xl border"
          style={{
            borderColor: '#FECACA',
            backgroundColor: '#FEF2F2',
            opacity: signingOut ? 0.7 : 1,
          }}
          accessibilityRole="button"
        >
          {signingOut ? (
            <ActivityIndicator size="small" color={colors.brand.primary} />
          ) : (
            <Ionicons
              name="log-out-outline"
              size={20}
              color={colors.brand.primary}
            />
          )}
          <Text
            className="ml-2 text-sm font-bold"
            style={{ color: colors.brand.primary }}
          >
            {signingOut ? 'Signing Out...' : 'Sign Out'}
          </Text>
        </TouchableOpacity>

        <Text
          className="mt-6 text-center text-[11px] font-semibold tracking-wider"
          style={{ color: colors.text.muted }}
        >
          ADAPTIVE AI HONEYPOT & DECEPTION NETWORK
        </Text>
        <Text
          className="mt-1 text-center text-[11px]"
          style={{ color: colors.text.disabled }}
        >
          Version 1.0.0
        </Text>
      </ScrollView>
    </View>
  );
}
