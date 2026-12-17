export type NotificationCategory = 'ioc' | 'decoy' | 'ai' | 'system';
export type NotificationGroup = 'Today' | 'Yesterday' | 'Earlier';
export type NotificationFilter = 'all' | 'unread';

export interface AppNotification {
  id: string;
  category: NotificationCategory;
  title: string;
  description: string;
  timestamp: string;
  group: NotificationGroup;
  read: boolean;
  route: string;
}
