import { Link, Stack } from 'expo-router';
import { Text, View } from 'react-native';

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: 'Not Found' }} />
      <View className="flex-1 items-center justify-center bg-slate-50 px-6">
        <Text className="text-xl font-bold text-slate-900">
          Screen Not Found
        </Text>
        <Text className="mt-2 text-center text-sm text-slate-500">
          The requested route does not exist.
        </Text>
        <Link href="/" className="mt-6 rounded-xl bg-blue-600 px-5 py-3">
          <Text className="font-semibold text-white">Go Home</Text>
        </Link>
      </View>
    </>
  );
}
