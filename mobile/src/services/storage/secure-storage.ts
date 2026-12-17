import * as SecureStore from 'expo-secure-store';

const AUTH_TOKEN_KEY = 'authToken';

export async function getAuthToken(): Promise<string | null> {
  return SecureStore.getItemAsync(AUTH_TOKEN_KEY);
}

export async function setAuthToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(AUTH_TOKEN_KEY, token);
}

export async function deleteAuthToken(): Promise<void> {
  await SecureStore.deleteItemAsync(AUTH_TOKEN_KEY);
}

export async function getStoredItem(key: string): Promise<string | null> {
  if (key === AUTH_TOKEN_KEY) return null;
  return SecureStore.getItemAsync(key);
}

export async function setStoredItem(key: string, value: string): Promise<void> {
  if (key === AUTH_TOKEN_KEY) return;
  await SecureStore.setItemAsync(key, value);
}

export async function deleteStoredItem(key: string): Promise<void> {
  if (key === AUTH_TOKEN_KEY) return;
  await SecureStore.deleteItemAsync(key);
}
