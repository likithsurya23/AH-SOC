import { View } from 'react-native';
import { Redirect, Stack } from 'expo-router';
import { LoadingIndicator } from '@/components/feedback/LoadingIndicator';
import { useAuth } from '@/features/auth';
import { SocketProvider } from '@/services/socket/SocketProvider';
import { colors } from '@/theme';

export default function ProtectedLayout() {
  const { isAuthenticated, isHydrating } = useAuth();

  if (isHydrating) {
    return (
      <View
        className="flex-1 justify-center"
        style={{ backgroundColor: colors.background.primary }}
      >
        <LoadingIndicator message="Verifying session..." />
      </View>
    );
  }

  if (!isAuthenticated) {
    return <Redirect href="/(auth)/login" />;
  }

  return (
    <SocketProvider>
      <Stack screenOptions={{ headerShown: false }} />
    </SocketProvider>
  );
}
