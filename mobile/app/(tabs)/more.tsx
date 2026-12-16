
import { ScrollView, View, Text, TouchableOpacity, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useAuth } from '../../context/AuthContext';

const settings = [
  { title: 'Profile', subtitle: 'Manage your account', icon: 'person-outline' },
  { title: 'Notifications', subtitle: 'Manage security alerts', icon: 'notifications-outline' },
  { title: 'Security Settings', subtitle: 'Application security preferences', icon: 'shield-checkmark-outline' },
  { title: 'API Configuration', subtitle: 'Backend connection settings', icon: 'server-outline' },
  { title: 'About Application', subtitle: 'Version and application details', icon: 'information-circle-outline' },
];

export default function MoreScreen() {
  const { user, logout } = useAuth();

  const handleLogout = () => {
    Alert.alert(
      'Sign Out',
      'Are you sure you want to sign out?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: () => {
            logout();
            router.replace('/(auth)/login');
          },
        },
      ]
    );
  };

  return (
    <ScrollView className="flex-1 bg-slate-50">
      <View className="bg-blue-700 px-6 pb-8 pt-14">
        <Text className="text-sm text-blue-200">APPLICATION</Text>
        <Text className="mt-1 text-2xl font-bold text-white">
          More & Settings
        </Text>
        <Text className="mt-2 text-sm text-blue-100">
          Manage your application preferences.
        </Text>
      </View>

      <View className="px-5 py-6">

        {/* User Profile Card */}
        <View className="mb-6 rounded-2xl border border-slate-200 bg-white p-5">
          <View className="flex-row items-center">
            <View className="h-14 w-14 items-center justify-center rounded-full bg-blue-100">
              <Ionicons name="person" size={28} color="#2563EB" />
            </View>

            <View className="ml-4 flex-1">
              <Text className="text-lg font-bold text-slate-900">
                {user?.name || 'User'}
              </Text>
              <Text className="mt-1 text-sm text-slate-500">
                {user?.role || 'User'}
              </Text>
            </View>
          </View>

          <View className="mt-4 border-t border-slate-100 pt-4">
            <Text className="text-xs font-semibold text-slate-400">
              EMAIL ADDRESS
            </Text>
            <Text className="mt-1 text-sm text-slate-700">
              {user?.email || 'Not available'}
            </Text>

            <Text className="mt-4 text-xs font-semibold text-slate-400">
              ACCOUNT ROLE
            </Text>
            <Text className="mt-1 text-sm font-medium capitalize text-slate-700">
              {user?.role || 'Not available'}
            </Text>
          </View>
        </View>

        {/* General Settings */}
        <Text className="mb-3 text-lg font-bold text-slate-900">
          General Settings
        </Text>

        {settings.map((item) => (
          <TouchableOpacity
            key={item.title}
            className="mb-3 flex-row items-center rounded-2xl border border-slate-200 bg-white p-4"
            onPress={() =>
              Alert.alert(item.title, 'This feature will be available soon.')
            }
          >
            <View className="h-11 w-11 items-center justify-center rounded-xl bg-blue-50">
              <Ionicons
                name={item.icon as any}
                size={22}
                color="#2563EB"
              />
            </View>

            <View className="ml-3 flex-1">
              <Text className="font-semibold text-slate-900">
                {item.title}
              </Text>
              <Text className="mt-1 text-xs text-slate-500">
                {item.subtitle}
              </Text>
            </View>

            <Ionicons name="chevron-forward" size={19} color="#94A3B8" />
          </TouchableOpacity>
        ))}

        {/* Sign Out */}
        <TouchableOpacity
          className="mt-5 h-14 flex-row items-center justify-center rounded-xl border border-red-200 bg-red-50"
          onPress={handleLogout}
        >
          <Ionicons name="log-out-outline" size={21} color="#DC2626" />
          <Text className="ml-2 font-bold text-red-600">
            Sign Out
          </Text>
        </TouchableOpacity>

        {/* Footer */}
        <Text className="mt-7 text-center text-xs text-slate-400">
          ADAPTIVE AI HONEYPOT & DECEPTION NETWORK
        </Text>

        <Text className="mt-2 text-center text-xs text-slate-400">
          Version 1.0.0
        </Text>

      </View>
    </ScrollView>
  );
}
