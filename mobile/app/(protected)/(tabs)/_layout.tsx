import type { ComponentProps } from 'react';
import type { ColorValue } from 'react-native';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { colors } from '@/theme';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

function tabIcon(name: IoniconName) {
  return ({ color, size }: { color: ColorValue; size: number }) => (
    <Ionicons
      name={name}
      size={size}
      color={typeof color === 'number' || color == null ? undefined : color}
    />
  );
}

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brand.primary,
        tabBarInactiveTintColor: colors.text.muted,
        tabBarStyle: {
          height: 65,
          paddingBottom: 8,
          paddingTop: 8,
          backgroundColor: colors.background.surface,
          borderTopColor: colors.border.light,
        },
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: '600',
        },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: 'Home',
          tabBarIcon: tabIcon('grid-outline'),
        }}
      />

      <Tabs.Screen
        name="monitor"
        options={{
          title: 'Monitor',
          tabBarIcon: tabIcon('pulse-outline'),
        }}
      />

      <Tabs.Screen
        name="ai-analysis"
        options={{
          title: 'AI Analysis',
          tabBarIcon: tabIcon('hardware-chip-outline'),
        }}
      />

      <Tabs.Screen
        name="threats"
        options={{
          title: 'Threats',
          tabBarIcon: tabIcon('shield-checkmark-outline'),
        }}
      />

      <Tabs.Screen
        name="more"
        options={{
          title: 'More',
          tabBarIcon: tabIcon('menu-outline'),
        }}
      />
    </Tabs>
  );
}
