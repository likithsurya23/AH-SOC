
import { ScrollView, View, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const stats = [
  { title: 'Total Attacks', value: '1,284', icon: 'shield-outline', color: 'text-blue-600', bg: 'bg-blue-50' },
  { title: 'Active Sessions', value: '24', icon: 'pulse-outline', color: 'text-green-600', bg: 'bg-green-50' },
  { title: 'Critical Threats', value: '08', icon: 'warning-outline', color: 'text-red-600', bg: 'bg-red-50' },
  { title: 'Captured IOCs', value: '356', icon: 'bug-outline', color: 'text-purple-600', bg: 'bg-purple-50' },
];

export default function HomeScreen() {
  return (
    <ScrollView className="flex-1 bg-slate-50" showsVerticalScrollIndicator={false}>
      <View className="bg-blue-700 px-6 pb-8 pt-14">
        <View className="flex-row items-center justify-between">
          <View>
            <Text className="text-sm text-blue-100">ADAPTIVE AI</Text>
            <Text className="mt-1 text-2xl font-bold text-white">
              Security Dashboard
            </Text>
          </View>
          <View className="h-11 w-11 items-center justify-center rounded-full bg-blue-500">
            <Ionicons name="person-outline" size={23} color="white" />
          </View>
        </View>

        <View className="mt-7 rounded-2xl border border-blue-400 bg-blue-600 p-4">
          <View className="flex-row items-center">
            <View className="mr-3 h-3 w-3 rounded-full bg-green-400" />
            <Text className="font-semibold text-white">System Operational</Text>
          </View>
          <Text className="mt-2 text-sm text-blue-100">
            Honeypot network is monitoring incoming activity.
          </Text>
        </View>
      </View>

      <View className="-mt-1 px-5 py-6">
        <Text className="mb-4 text-lg font-bold text-slate-900">
          Security Overview
        </Text>

        <View className="flex-row flex-wrap justify-between">
          {stats.map((item) => (
            <View key={item.title} className="mb-4 w-[48%] rounded-2xl border border-slate-200 bg-white p-4">
              <View className={`mb-4 h-10 w-10 items-center justify-center rounded-xl ${item.bg}`}>
                <Ionicons name={item.icon as any} size={21} color={
                  item.color.includes('blue') ? '#2563EB' :
                    item.color.includes('green') ? '#16A34A' :
                      item.color.includes('red') ? '#DC2626' : '#9333EA'
                } />
              </View>
              <Text className="text-2xl font-bold text-slate-900">{item.value}</Text>
              <Text className="mt-1 text-xs text-slate-500">{item.title}</Text>
            </View>
          ))}
        </View>

        <View className="mb-5 rounded-2xl border border-slate-200 bg-white p-5">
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
        </View>

        <Text className="mb-4 text-lg font-bold text-slate-900">
          Quick Access
        </Text>

        <TouchableOpacity
          className="mb-3 flex-row items-center justify-between rounded-2xl bg-white p-4"
          onPress={() => { }}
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

        <Text className="mb-3 mt-4 text-xs text-slate-400">
          DEMONSTRATION DATA · NOT CONNECTED TO BACKEND
        </Text>
      </View>
    </ScrollView>
  );
}
