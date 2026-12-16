
import { ScrollView, View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const responders = [
  {
    name: 'Rule-Based Responder',
    description: 'Predefined command responses',
    status: 'Active',
    color: 'blue',
    icon: 'code-slash-outline',
  },
  {
    name: 'LLM Responder',
    description: 'AI-generated terminal responses',
    status: 'Active',
    color: 'purple',
    icon: 'hardware-chip-outline',
  },
  {
    name: 'Validated LLM',
    description: 'AI responses with simulator validation and fallback',
    status: 'Active',
    color: 'green',
    icon: 'shield-checkmark-outline',
  },
];

export default function AIAnalysisScreen() {
  return (
    <ScrollView className="flex-1 bg-slate-50">
      <View className="bg-blue-700 px-6 pb-8 pt-14">
        <Text className="text-sm text-blue-200">INTELLIGENCE ENGINE</Text>
        <Text className="mt-1 text-2xl font-bold text-white">
          AI Responder Analysis
        </Text>
        <Text className="mt-2 text-sm text-blue-100">
          Analyze adaptive honeypot response mechanisms.
        </Text>

        <View className="mt-5 rounded-2xl bg-blue-600 p-5">
          <View className="flex-row items-center">
            <Ionicons name="hardware-chip" size={25} color="white" />
            <Text className="ml-3 font-bold text-white">AI Engine Status</Text>
          </View>
          <Text className="mt-3 text-3xl font-bold text-white">Ready</Text>
          <Text className="mt-1 text-xs text-blue-100">
            Demonstration interface
          </Text>
        </View>
      </View>

      <View className="px-5 py-6">
        <Text className="mb-4 text-lg font-bold text-slate-900">
          Responder Modes
        </Text>

        {responders.map((item) => (
          <View key={item.name} className="mb-4 rounded-2xl border border-slate-200 bg-white p-4">
            <View className="flex-row items-center">
              <View className={`h-12 w-12 items-center justify-center rounded-xl ${item.color === 'blue' ? 'bg-blue-50' :
                  item.color === 'purple' ? 'bg-purple-50' : 'bg-green-50'
                }`}>
                <Ionicons
                  name={item.icon as any}
                  size={24}
                  color={
                    item.color === 'blue' ? '#2563EB' :
                      item.color === 'purple' ? '#9333EA' : '#16A34A'
                  }
                />
              </View>
              <View className="ml-3 flex-1">
                <Text className="font-bold text-slate-900">{item.name}</Text>
                <Text className="mt-1 text-xs text-slate-500">
                  {item.description}
                </Text>
              </View>
            </View>
            <View className="mt-4 self-start rounded-full bg-green-100 px-3 py-1">
              <Text className="text-xs font-semibold text-green-700">
                {item.status}
              </Text>
            </View>
          </View>
        ))}

        <Text className="mb-4 mt-3 text-lg font-bold text-slate-900">
          Performance Metrics
        </Text>

        <View className="rounded-2xl border border-slate-200 bg-white p-5">
          <View className="mb-5 flex-row justify-between">
            <Text className="text-sm text-slate-600">Average Response Time</Text>
            <Text className="font-bold text-slate-900">245 ms</Text>
          </View>

          <View className="mb-5 flex-row justify-between">
            <Text className="text-sm text-slate-600">Response Consistency</Text>
            <Text className="font-bold text-slate-900">96%</Text>
          </View>

          <View className="flex-row justify-between">
            <Text className="text-sm text-slate-600">Fallback Rate</Text>
            <Text className="font-bold text-slate-900">4%</Text>
          </View>
        </View>

        <View className="mt-5 rounded-2xl border border-purple-100 bg-purple-50 p-4">
          <Text className="font-bold text-purple-900">
            Validation Pipeline
          </Text>
          <Text className="mt-2 text-sm leading-6 text-purple-800">
            Attacker Command → LLM Response → Simulator Validation →
            Validated Response or Rule-Based Fallback.
          </Text>
        </View>

        <Text className="mt-5 text-center text-xs text-slate-400">
          DEMONSTRATION METRICS · AI BACKEND NOT CONNECTED
        </Text>
      </View>
    </ScrollView>
  );
}
