export type RefreshIntervalSeconds = 15 | 30 | 60;
export type TimeFormatOption = '12h' | '24h';

export interface NotificationPreferences {
  threatIntelligence: boolean;
  decoyOutages: boolean;
  aiResponderAlerts: boolean;
}

export interface AppSettings {
  notifications: NotificationPreferences;
  refreshIntervalSeconds: RefreshIntervalSeconds;
  timeFormat: TimeFormatOption;
}
