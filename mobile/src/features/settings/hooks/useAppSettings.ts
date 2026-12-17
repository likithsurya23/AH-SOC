import { useCallback, useEffect, useState } from 'react';
import {
  clearTemporaryAppCache,
  getSettingsSnapshot,
  hydrateAppSettings,
  resetAppSettingsToDefaults,
  subscribeSettings,
  updateNotificationPreference,
  updateRefreshInterval,
  updateTimeFormat,
} from '../store/settings.store';
import type {
  AppSettings,
  NotificationPreferences,
  RefreshIntervalSeconds,
  TimeFormatOption,
} from '../types/settings.types';

export function useAppSettings() {
  const [settings, setSettings] = useState<AppSettings>(() =>
    getSettingsSnapshot()
  );

  useEffect(() => {
    void hydrateAppSettings();
    return subscribeSettings(() => {
      setSettings(getSettingsSnapshot());
    });
  }, []);

  const setNotificationPref = useCallback(
    (key: keyof NotificationPreferences, value: boolean) => {
      console.log('[Settings] Notification preference updated:', key, value);
      updateNotificationPreference(key, value);
    },
    []
  );

  const setRefreshInterval = useCallback((seconds: RefreshIntervalSeconds) => {
    console.log('[Settings] Refresh interval updated:', seconds);
    updateRefreshInterval(seconds);
  }, []);

  const setTimeFormat = useCallback((format: TimeFormatOption) => {
    console.log('[Settings] Time format updated:', format);
    updateTimeFormat(format);
  }, []);

  const clearCache = useCallback(async () => {
    console.log('[Settings] Temporary cache cleared');
    await clearTemporaryAppCache();
  }, []);

  const resetDefaults = useCallback(async () => {
    console.log('[Settings] Preferences reset to defaults');
    await resetAppSettingsToDefaults();
  }, []);

  return {
    settings,
    setNotificationPref,
    setRefreshInterval,
    setTimeFormat,
    clearCache,
    resetDefaults,
  };
}
