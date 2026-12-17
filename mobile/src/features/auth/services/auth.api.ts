import apiClient from '@/services/api/client';
import { disconnectSocket } from '@/services/socket/socket.client';
import {
  deleteAuthToken,
  deleteStoredItem,
  getAuthToken,
  getStoredItem,
  setAuthToken,
  setStoredItem,
} from '@/services/storage/secure-storage';
import type { AuthUser, LoginResponse } from '../types/auth.types';

const AUTH_USER_KEY = 'authUser';

export async function loginUser(
  email: string,
  password: string
): Promise<LoginResponse> {
  const response = await apiClient.post<LoginResponse>('/auth/login', {
    email: email.trim().toLowerCase(),
    password,
  });

  await Promise.all([
    setAuthToken(response.data.token),
    setStoredItem(AUTH_USER_KEY, JSON.stringify(response.data.user)),
  ]);

  return response.data;
}

export async function fetchUserProfile(): Promise<AuthUser> {
  const response = await apiClient.get<{ user: AuthUser }>('/users/profile');
  await setStoredItem(AUTH_USER_KEY, JSON.stringify(response.data.user));
  return response.data.user;
}

export async function changePassword(
  currentPassword: string,
  newPassword: string
): Promise<{ message: string }> {
  const response = await apiClient.post<{ message: string }>('/auth/change-password', {
    currentPassword,
    newPassword,
  });
  return response.data;
}

export async function restoreStoredSession(): Promise<AuthUser | null> {
  const [token, rawUser] = await Promise.all([
    getAuthToken(),
    getStoredItem(AUTH_USER_KEY),
  ]);

  if (!token || !rawUser) {
    return null;
  }

  try {
    return JSON.parse(rawUser) as AuthUser;
  } catch {
    return null;
  }
}

export async function logoutUser(): Promise<void> {
  try {
    const token = await getAuthToken();
    if (token) {
      await apiClient.post('/auth/logout');
    }
  } catch {
    // Always clear local session even if server is unreachable or token already expired
  } finally {
    disconnectSocket();
    await Promise.all([deleteAuthToken(), deleteStoredItem(AUTH_USER_KEY)]);
  }
}
