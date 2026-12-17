import { View } from 'react-native';
import { Redirect } from 'expo-router';
import { LoadingIndicator } from '@/components/feedback/LoadingIndicator';
import { useAuth } from '@/features/auth';
import { colors } from '@/theme';

export default function Index() {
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

  return isAuthenticated ? (
    <Redirect href="/(protected)/(tabs)/home" />
  ) : (
    <Redirect href="/(auth)/login" />
  );
}
