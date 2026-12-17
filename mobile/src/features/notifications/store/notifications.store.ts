import apiClient from '@/services/api/client';
import type {
  AppNotification,
  NotificationCategory,
  NotificationGroup,
} from '../types/notification.types';

type Listener = () => void;

interface BackendNotification {
  notificationId: string;
  category: 'ioc_review' | 'decoy_status' | 'ai_responder' | 'system_alert';
  title: string;
  description: string;
  isRead: boolean;
  createdAt: string;
  deepLink?: string | null;
}

let notificationsState: AppNotification[] = [];
const listeners = new Set<Listener>();

function notify() {
  listeners.forEach((listener) => listener());
}

function mapCategory(category: BackendNotification['category']): NotificationCategory {
  if (category === 'ioc_review') return 'ioc';
  if (category === 'decoy_status') return 'decoy';
  if (category === 'ai_responder') return 'ai';
  return 'system';
}

function computeGroup(iso: string): NotificationGroup {
  const date = new Date(iso);
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startYesterday = startToday - 24 * 60 * 60 * 1000;
  const ts = date.getTime();
  if (ts >= startToday) return 'Today';
  if (ts >= startYesterday) return 'Yesterday';
  return 'Earlier';
}

function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function mapNotification(n: BackendNotification): AppNotification {
  return {
    id: n.notificationId,
    title: n.title,
    description: n.description,
    category: mapCategory(n.category),
    timestamp: formatTimestamp(n.createdAt),
    group: computeGroup(n.createdAt),
    read: Boolean(n.isRead),
    route: n.deepLink || '/(protected)/(tabs)/home',
  };
}

export function subscribeNotifications(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getNotificationsSnapshot(): AppNotification[] {
  return notificationsState;
}

export function getUnreadNotificationsCount(): number {
  return notificationsState.filter((n) => !n.read).length;
}

export async function fetchNotificationsFromServer(): Promise<AppNotification[]> {
  const { data } = await apiClient.get<{ notifications: BackendNotification[] }>('/notifications');
  notificationsState = data.notifications.map(mapNotification);
  notify();
  return notificationsState;
}

export async function markNotificationAsRead(id: string): Promise<void> {
  await apiClient.patch(`/notifications/${encodeURIComponent(id)}/read`);
  notificationsState = notificationsState.map((item) =>
    item.id === id ? { ...item, read: true } : item
  );
  notify();
}

export async function markAllNotificationsAsRead(): Promise<void> {
  await apiClient.patch('/notifications/read-all');
  notificationsState = notificationsState.map((item) => ({ ...item, read: true }));
  notify();
}

export async function clearAllNotifications(): Promise<void> {
  await apiClient.delete('/notifications');
  notificationsState = [];
  notify();
}
