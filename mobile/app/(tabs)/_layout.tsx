
import type { ComponentProps } from 'react';
import type { ColorValue } from 'react-native';
import { Tabs, Redirect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';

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
  const { isAuthenticated } = useAuth();

  if (!isAuthenticated) {
    return <Redirect href="/(auth)/login" />;
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#2563EB',
        tabBarInactiveTintColor: '#94A3B8',
        tabBarStyle: {
          height: 65,
          paddingBottom: 8,
          paddingTop: 8,
          backgroundColor: '#FFFFFF',
          borderTopColor: '#E2E8F0',
        },
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: '600',
        },
      }}
    >
      <Tabs.Screen name="home" options={{ title: 'Home', tabBarIcon: tabIcon('grid-outline') }} />
      <Tabs.Screen name="monitor" options={{ title: 'Monitor', tabBarIcon: tabIcon('pulse-outline') }} />
      <Tabs.Screen name="ai-analysis" options={{ title: 'AI Analysis', tabBarIcon: tabIcon('hardware-chip-outline') }} />
      <Tabs.Screen name="threats" options={{ title: 'Threats', tabBarIcon: tabIcon('shield-checkmark-outline') }} />
      <Tabs.Screen name="more" options={{ title: 'More', tabBarIcon: tabIcon('menu-outline') }} />
    </Tabs>
  );
}
