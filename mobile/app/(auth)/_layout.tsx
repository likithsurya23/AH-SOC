import { View } from 'react-native';
import { Redirect, Stack } from 'expo-router';
import { LoadingIndicator } from '@/components/feedback/LoadingIndicator';
import { useAuth } from '@/features/auth';
import { colors } from '@/theme';

export default function AuthLayout() {
  const { isAuthenticated, isHydrating } = useAuth();

  if (isHydrating) {
    return (
      <View
        className="flex-1 justify-center"
        style={{ backgroundColor: colors.background.primary }}
      >
        <LoadingIndicator message="Restoring session..." />
      </View>
    );
  }

  if (isAuthenticated) {
    return <Redirect href="/(protected)/(tabs)/home" />;
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}
