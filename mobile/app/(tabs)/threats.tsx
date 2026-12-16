
import { ScrollView, View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const indicators = [
  {
    value: '192.168.1.105',
    type: 'IP Address',
    source: 'SSH Brute Force',
    severity: 'Critical',
  },
  {
    value: 'malicious-login.sh',
    type: 'File Name',
    source: 'Command Execution',
    severity: 'High',
  },
  {
    value: '45.83.12.90',
    type: 'IP Address',
    source: 'Port Scanning',
    severity: 'Medium',
  },
  {
    value: 'wget suspicious-payload',
    type: 'Command Pattern',
    source: 'Payload Download',
    severity: 'High',
  },
];

export default function ThreatsScreen() {
  return (
    <ScrollView className="flex-1 bg-slate-50">
      <View className="bg-blue-700 px-6 pb-8 pt-14">
        <Text className="text-sm text-blue-200">CYBER INTELLIGENCE</Text>
        <Text className="mt-1 text-2xl font-bold text-white">
          Threat Intelligence
        </Text>
        <Text className="mt-2 text-sm text-blue-100">
          Analyze indicators captured by honeypot sessions.
        </Text>

        <View className="mt-5 flex-row items-center rounded-2xl bg-blue-600 p-5">
          <Ionicons name="shield-checkmark" size={32} color="white" />
          <View className="ml-4">
            <Text className="text-sm text-blue-100">Total Indicators</Text>
            <Text className="text-3xl font-bold text-white">356</Text>
          </View>
        </View>
      </View>

      <View className="px-5 py-6">
        <Text className="mb-4 text-lg font-bold text-slate-900">
          Intelligence Overview
        </Text>

        <View className="mb-6 flex-row justify-between">
          <View className="w-[48%] rounded-2xl bg-white p-4">
            <Text className="text-xs text-slate-500">IP Addresses</Text>
            <Text className="mt-2 text-2xl font-bold text-blue-600">128</Text>
          </View>
          <View className="w-[48%] rounded-2xl bg-white p-4">
            <Text className="text-xs text-slate-500">Suspicious Commands</Text>
            <Text className="mt-2 text-2xl font-bold text-purple-600">94</Text>
          </View>
        </View>

        <View className="mb-6 flex-row justify-between">
          <View className="w-[48%] rounded-2xl bg-white p-4">
            <Text className="text-xs text-slate-500">File Indicators</Text>
            <Text className="mt-2 text-2xl font-bold text-orange-600">76</Text>
          </View>
          <View className="w-[48%] rounded-2xl bg-white p-4">
            <Text className="text-xs text-slate-500">High Risk</Text>
            <Text className="mt-2 text-2xl font-bold text-red-600">18</Text>
          </View>
        </View>

        <Text className="mb-4 text-lg font-bold text-slate-900">
          Captured Indicators
        </Text>

        {indicators.map((item, index) => (
          <View key={index} className="mb-3 rounded-2xl border border-slate-200 bg-white p-4">
            <View className="flex-row items-center justify-between">
              <Text className="font-bold text-slate-900">{item.type}</Text>
              <View className={`rounded-full px-3 py-1 ${item.severity === 'Critical' ? 'bg-red-100' :
                  item.severity === 'High' ? 'bg-orange-100' : 'bg-yellow-100'
                }`}>
                <Text className={`text-xs font-semibold ${item.severity === 'Critical' ? 'text-red-700' :
                    item.severity === 'High' ? 'text-orange-700' : 'text-yellow-700'
                  }`}>
                  {item.severity}
                </Text>
              </View>
            </View>

            <Text className="mt-3 text-base font-semibold text-blue-700">
              {item.value}
            </Text>
            <Text className="mt-2 text-xs text-slate-500">
              Source: {item.source}
            </Text>
          </View>
        ))}

        <View className="mt-4 rounded-2xl border border-blue-100 bg-blue-50 p-4">
          <Text className="font-bold text-blue-900">
            Threat Rule Generation
          </Text>
          <Text className="mt-2 text-sm leading-6 text-blue-800">
            Captured indicators can be reviewed and converted into
            YARA and Snort rule drafts for analyst approval.
          </Text>
        </View>

        <Text className="mt-5 text-center text-xs text-slate-400">
          DEMONSTRATION DATA · NOT LIVE THREAT INTELLIGENCE
        </Text>
      </View>
    </ScrollView>
  );
}
