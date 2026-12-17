import apiClient from '@/services/api/client';
import {
  deleteStoredItem,
  getAuthToken,
  getStoredItem,
  setStoredItem,
} from '@/services/storage/secure-storage';
import type {
  AppSettings,
  NotificationPreferences,
  RefreshIntervalSeconds,
  TimeFormatOption,
} from '../types/settings.types';

const SETTINGS_STORAGE_KEY = 'adaptive_honeypot_app_settings';
const TEMP_CACHE_KEY = 'adaptive_honeypot_temp_cache';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  notifications: {
    threatIntelligence: true,
    decoyOutages: true,
    aiResponderAlerts: true,
  },
  refreshIntervalSeconds: 30,
  timeFormat: '24h',
};

type Listener = () => void;

let settingsState: AppSettings = {
  ...DEFAULT_APP_SETTINGS,
  notifications: { ...DEFAULT_APP_SETTINGS.notifications },
};
let hasHydrated = false;
const listeners = new Set<Listener>();

function notify() {
  listeners.forEach((listener) => listener());
}

async function persistSettings(next: AppSettings): Promise<void> {
  try {
    await setStoredItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    const token = await getAuthToken();
    if (token) {
      await apiClient.patch('/users/preferences', next);
    }
  } catch {
    // Non-critical preference persistence failure
  }
}

export async function hydrateAppSettings(): Promise<AppSettings> {
  try {
    const token = await getAuthToken();
    if (token) {
      const { data } = await apiClient.get<{ preferences: Partial<AppSettings> }>(
        '/users/preferences'
      );
      if (data.preferences) {
        settingsState = {
          notifications: {
            ...DEFAULT_APP_SETTINGS.notifications,
            ...(data.preferences.notifications ?? {}),
          },
          refreshIntervalSeconds:
            data.preferences.refreshIntervalSeconds === 15 ||
            data.preferences.refreshIntervalSeconds === 30 ||
            data.preferences.refreshIntervalSeconds === 60
              ? data.preferences.refreshIntervalSeconds
              : DEFAULT_APP_SETTINGS.refreshIntervalSeconds,
          timeFormat:
            data.preferences.timeFormat === '12h' ||
            data.preferences.timeFormat === '24h'
              ? data.preferences.timeFormat
              : DEFAULT_APP_SETTINGS.timeFormat,
        };
        await setStoredItem(SETTINGS_STORAGE_KEY, JSON.stringify(settingsState));
        hasHydrated = true;
        notify();
        return settingsState;
      }
    }
  } catch {
    // Fall back to local storage if backend is unreachable
  }

  if (hasHydrated) return settingsState;

  try {
    const raw = await getStoredItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      settingsState = {
        notifications: {
          ...DEFAULT_APP_SETTINGS.notifications,
          ...(parsed.notifications ?? {}),
        },
        refreshIntervalSeconds:
          parsed.refreshIntervalSeconds === 15 ||
          parsed.refreshIntervalSeconds === 30 ||
          parsed.refreshIntervalSeconds === 60
            ? parsed.refreshIntervalSeconds
            : DEFAULT_APP_SETTINGS.refreshIntervalSeconds,
        timeFormat:
          parsed.timeFormat === '12h' || parsed.timeFormat === '24h'
            ? parsed.timeFormat
            : DEFAULT_APP_SETTINGS.timeFormat,
      };
    }
  } catch {
    settingsState = {
      ...DEFAULT_APP_SETTINGS,
      notifications: { ...DEFAULT_APP_SETTINGS.notifications },
    };
  } finally {
    hasHydrated = true;
    notify();
  }

  return settingsState;
}

export function subscribeSettings(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getSettingsSnapshot(): AppSettings {
  return settingsState;
}

export function updateNotificationPreference(
  key: keyof NotificationPreferences,
  value: boolean
): void {
  settingsState = {
    ...settingsState,
    notifications: {
      ...settingsState.notifications,
      [key]: value,
    },
  };
  notify();
  void persistSettings(settingsState);
}

export function updateRefreshInterval(seconds: RefreshIntervalSeconds): void {
  settingsState = {
    ...settingsState,
    refreshIntervalSeconds: seconds,
  };
  notify();
  void persistSettings(settingsState);
}

export function updateTimeFormat(format: TimeFormatOption): void {
  settingsState = {
    ...settingsState,
    timeFormat: format,
  };
  notify();
  void persistSettings(settingsState);
}

export async function clearTemporaryAppCache(): Promise<void> {
  // Only clears temporary UI cache keys; never touches authToken or security records
  await deleteStoredItem(TEMP_CACHE_KEY);
}

export async function resetAppSettingsToDefaults(): Promise<void> {
  settingsState = {
    ...DEFAULT_APP_SETTINGS,
    notifications: { ...DEFAULT_APP_SETTINGS.notifications },
  };
  notify();
  await persistSettings(settingsState);
}
