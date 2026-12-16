
import { ScrollView, View, Text, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const attacks = [
  { ip: '192.168.1.105', type: 'SSH Brute Force', target: 'SSH Honeypot', time: '10:42:15', severity: 'Critical' },
  { ip: '45.83.12.90', type: 'Port Scanning', target: 'Network Decoy', time: '10:39:42', severity: 'Medium' },
  { ip: '103.24.56.12', type: 'Command Injection', target: 'SSH Honeypot', time: '10:35:18', severity: 'High' },
  { ip: '185.22.10.44', type: 'Directory Enumeration', target: 'HTTP Honeypot', time: '10:31:05', severity: 'Low' },
];

export default function MonitorScreen() {
  return (
    <ScrollView className="flex-1 bg-slate-50" showsVerticalScrollIndicator={false}>
      <View className="bg-blue-700 px-6 pb-7 pt-14">
        <Text className="text-sm text-blue-200">SECURITY OPERATIONS</Text>
        <Text className="mt-1 text-2xl font-bold text-white">
          Live Monitoring
        </Text>
        <Text className="mt-2 text-sm text-blue-100">
          Monitor incoming honeypot activity.
        </Text>

        <View className="mt-5 flex-row items-center rounded-xl bg-green-500/20 p-4">
          <View className="mr-3 h-3 w-3 rounded-full bg-green-400" />
          <View>
            <Text className="font-bold text-white">Monitoring Active</Text>
            <Text className="text-xs text-green-100">All decoy services operational</Text>
          </View>
        </View>
      </View>

      <View className="px-5 py-6">
        <View className="mb-5 flex-row justify-between">
          <View className="w-[48%] rounded-2xl bg-white p-4">
            <Text className="text-sm text-slate-500">Active Sessions</Text>
            <Text className="mt-2 text-3xl font-bold text-blue-600">24</Text>
          </View>
          <View className="w-[48%] rounded-2xl bg-white p-4">
            <Text className="text-sm text-slate-500">Attacks Today</Text>
            <Text className="mt-2 text-3xl font-bold text-red-600">186</Text>
          </View>
        </View>

        <Text className="mb-3 text-lg font-bold text-slate-900">
          Recent Attack Events
        </Text>

        <View className="mb-4 flex-row items-center rounded-xl border border-slate-200 bg-white px-3">
          <Ionicons name="search-outline" size={20} color="#94A3B8" />
          <TextInput
            placeholder="Search attack events..."
            placeholderTextColor="#94A3B8"
            className="flex-1 p-3 text-sm text-slate-900"
          />
        </View>

        {attacks.map((attack, index) => (
          <View key={index} className="mb-3 rounded-2xl border border-slate-200 bg-white p-4">
            <View className="flex-row items-center justify-between">
              <Text className="font-bold text-slate-900">{attack.type}</Text>
              <View className={`rounded-full px-3 py-1 ${attack.severity === 'Critical' ? 'bg-red-100' :
                attack.severity === 'High' ? 'bg-orange-100' :
                  attack.severity === 'Medium' ? 'bg-yellow-100' : 'bg-green-100'
                }`}>
                <Text className={`text-xs font-semibold ${attack.severity === 'Critical' ? 'text-red-700' :
                  attack.severity === 'High' ? 'text-orange-700' :
                    attack.severity === 'Medium' ? 'text-yellow-700' : 'text-green-700'
                  }`}>{attack.severity}</Text>
              </View>
            </View>

            <View className="mt-3 flex-row items-center">
              <Ionicons name="globe-outline" size={16} color="#64748B" />
              <Text className="ml-2 text-sm text-slate-600">{attack.ip}</Text>
            </View>

            <View className="mt-2 flex-row justify-between">
              <Text className="text-xs text-slate-500">{attack.target}</Text>
              <Text className="text-xs text-slate-400">{attack.time}</Text>
            </View>
          </View>
        ))}

        <Text className="mt-3 text-center text-xs text-slate-400">
          DEMONSTRATION DATA · NOT LIVE ATTACK EVENTS
        </Text>
      </View>
    </ScrollView>
  );
}
