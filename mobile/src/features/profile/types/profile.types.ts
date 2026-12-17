import type { ComponentProps } from 'react';
import type { Ionicons } from '@expo/vector-icons';

export type IoniconName = ComponentProps<typeof Ionicons>['name'];

export type MoreSectionSlug =
  | 'profile'
  | 'security'
  | 'decoys'
  | 'responder'
  | 'audit'
  | 'notifications'
  | 'settings'
  | 'about';

export interface MenuItem {
  id: MoreSectionSlug;
  title: string;
  subtitle: string;
  icon: IoniconName;
}

export interface DecoyConfigItem {
  id: string;
  name: string;
  protocol: string;
  port: number;
  status: 'Online' | 'Degraded' | 'Offline';
  image: string;
}

export interface ResponderModeOption {
  id: 'rule-based' | 'llm-unvalidated' | 'llm-validated';
  name: string;
  description: string;
  active: boolean;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  action: string;
  user: string;
  outcome: 'Success' | 'Denied' | 'Fallback';
}

export interface NotificationPreferences {
  securityAlerts: boolean;
  serviceOutages: boolean;
  pendingIocReviews: boolean;
}
