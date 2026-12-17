import { useCallback, useEffect, useMemo, useState } from 'react';
import { getApiErrorMessage } from '@/services/api/api-error';
import { useSocketSync } from '@/services/socket/SocketProvider';
import { SOCKET_EVENTS } from '@/services/socket/socket.events';
import {
  clearAllNotifications,
  fetchNotificationsFromServer,
  getNotificationsSnapshot,
  getUnreadNotificationsCount,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  subscribeNotifications,
} from '../store/notifications.store';
import type {
  AppNotification,
  NotificationFilter,
  NotificationGroup,
} from '../types/notification.types';

const GROUP_ORDER: NotificationGroup[] = ['Today', 'Yesterday', 'Earlier'];

export interface NotificationSection {
  title: NotificationGroup;
  data: AppNotification[];
}

export function useUnreadNotificationCount(): number {
  const [count, setCount] = useState(() => getUnreadNotificationsCount());

  useEffect(() => {
    void fetchNotificationsFromServer().catch(() => {});
    return subscribeNotifications(() => {
      setCount(getUnreadNotificationsCount());
    });
  }, []);

  useSocketSync(
    [
      SOCKET_EVENTS.NOTIFICATION_CREATED,
      SOCKET_EVENTS.NOTIFICATION_READ,
      SOCKET_EVENTS.NOTIFICATION_READ_ALL,
    ],
    () => {
      void fetchNotificationsFromServer().catch(() => {});
    },
    () => {
      void fetchNotificationsFromServer().catch(() => {});
    }
  );

  return count;
}

export function useNotifications() {
  const [notifications, setNotifications] = useState<AppNotification[]>(() =>
    getNotificationsSnapshot()
  );
  const [filter, setFilter] = useState<NotificationFilter>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return subscribeNotifications(() => {
      setNotifications(getNotificationsSnapshot());
    });
  }, []);

  const load = useCallback(async (isRefresh = false) => {
    try {
      setError(null);
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      await fetchNotificationsFromServer();
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  useSocketSync(
    [
      SOCKET_EVENTS.NOTIFICATION_CREATED,
      SOCKET_EVENTS.NOTIFICATION_READ,
      SOCKET_EVENTS.NOTIFICATION_READ_ALL,
    ],
    () => {
      void fetchNotificationsFromServer().catch(() => {});
    },
    () => {
      void load(true);
    }
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const sections: NotificationSection[] = useMemo(() => {
    const filtered =
      filter === 'unread'
        ? notifications.filter((n) => !n.read)
        : notifications;

    return GROUP_ORDER.map((group) => ({
      title: group,
      data: filtered.filter((n) => n.group === group),
    })).filter((section) => section.data.length > 0);
  }, [filter, notifications]);

  const markAsRead = useCallback((id: string) => {
    void markNotificationAsRead(id).catch((err) => {
      setError(getApiErrorMessage(err));
    });
  }, []);

  const markAllAsRead = useCallback(() => {
    void markAllNotificationsAsRead().catch((err) => {
      setError(getApiErrorMessage(err));
    });
  }, []);

  const clearAll = useCallback(() => {
    void clearAllNotifications().catch((err) => {
      setError(getApiErrorMessage(err));
    });
  }, []);

  const refresh = useCallback(() => {
    void load(true);
  }, [load]);

  return {
    notifications,
    totalCount: notifications.length,
    sections,
    filter,
    unreadCount,
    loading,
    refreshing,
    error,
    setFilter,
    markAsRead,
    markAllAsRead,
    clearAll,
    refresh,
  };
}
