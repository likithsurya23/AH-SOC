import Constants from 'expo-constants';
import { Platform } from 'react-native';

function resolveDefaultApiUrl(): string {
  const hostUri = Constants.expoConfig?.hostUri;
  const metroHost = hostUri?.split(':')[0];

  if (
    metroHost &&
    metroHost !== 'localhost' &&
    metroHost !== '127.0.0.1'
  ) {
    return `http://${metroHost}:5000/api`;
  }

  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:5000/api';
  }

  return 'http://localhost:5000/api';
}

export const ENV = {
  API_URL: process.env.EXPO_PUBLIC_API_URL?.trim() || resolveDefaultApiUrl(),
} as const;
