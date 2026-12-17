import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';

export function NetworkActivityCard() {
  return (
    <Card className="mb-5 p-5">
      <Text className="text-lg font-bold text-slate-900">
        Network Activity
      </Text>
      <Text className="mt-1 text-sm text-slate-500">
        Current honeypot monitoring status
      </Text>

      <View className="mt-5 flex-row items-center justify-between">
        <View>
          <Text className="text-3xl font-bold text-blue-600">24</Text>
          <Text className="text-xs text-slate-500">Active sessions</Text>
        </View>
        <View className="items-end">
          <Text className="text-xl font-bold text-green-600">Online</Text>
          <Text className="text-xs text-slate-500">Network status</Text>
        </View>
      </View>
    </Card>
  );
}

export function QuickAccess() {
  return (
    <View>
      <Text className="mb-4 text-lg font-bold text-slate-900">
        Quick Access
      </Text>

      <TouchableOpacity
        className="mb-3 flex-row items-center justify-between rounded-2xl bg-white p-4"
        onPress={() => {}}
      >
        <View className="flex-row items-center">
          <Ionicons name="pulse-outline" size={23} color="#2563EB" />
          <Text className="ml-3 font-semibold text-slate-800">
            Live Attack Monitoring
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color="#94A3B8" />
      </TouchableOpacity>

      <TouchableOpacity className="mb-3 flex-row items-center justify-between rounded-2xl bg-white p-4">
        <View className="flex-row items-center">
          <Ionicons name="hardware-chip-outline" size={23} color="#9333EA" />
          <Text className="ml-3 font-semibold text-slate-800">
            AI Responder Analysis
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color="#94A3B8" />
      </TouchableOpacity>
    </View>
  );
}
