import React from 'react';
import { Alert, RefreshControl, SectionList, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { LoadingIndicator } from '@/components/feedback/LoadingIndicator';
import { colors } from '@/theme';
import { NotificationCard } from '../components/NotificationCard';
import { NotificationFilters } from '../components/NotificationFilters';
import { NotificationsHeader } from '../components/NotificationsHeader';
import { useNotifications } from '../hooks/useNotifications';
import type { AppNotification } from '../types/notification.types';

export function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const {
    sections,
    filter,
    totalCount,
    unreadCount,
    loading,
    refreshing,
    error,
    setFilter,
    markAsRead,
    markAllAsRead,
    clearAll,
    refresh,
  } = useNotifications();

  const handleClearAll = () => {
    console.log('[Notifications] Clear button pressed');
    Alert.alert(
      'Clear Notifications',
      'Remove all notifications from the list? (Pull to refresh restores demo data.)',
      [
        {
          text: 'Cancel',
          style: 'cancel',
          onPress: () => console.log('[Notifications] Clear cancelled'),
        },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: clearAll,
        },
      ]
    );
  };

  const handleSelectNotification = (item: AppNotification) => {
    console.log(
      '[Notifications] Notification selected:',
      item.id,
      '->',
      item.route
    );
    markAsRead(item.id);
    router.push(item.route as Href);
  };

  return (
    <View
      className="flex-1"
      style={{ backgroundColor: colors.background.primary }}
    >
      <StatusBar style="light" />
      <NotificationsHeader
        totalCount={totalCount}
        unreadCount={unreadCount}
        onMarkAllRead={markAllAsRead}
        onClearAll={handleClearAll}
      />

      <View className="flex-1 px-5 pt-4">
        <NotificationFilters
          filter={filter}
          unreadCount={unreadCount}
          onChangeFilter={setFilter}
        />

        {loading ? (
          <LoadingIndicator message="Loading notifications..." />
        ) : error ? (
          <ErrorState message={error} onRetry={refresh} />
        ) : (
          <SectionList
            sections={sections}
            keyExtractor={(item) => item.id}
            showsVerticalScrollIndicator={false}
            stickySectionHeadersEnabled={false}
            contentContainerStyle={{
              paddingTop: 12,
              paddingBottom: Math.max(insets.bottom, 16) + 20,
              flexGrow: 1,
            }}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={refresh}
                tintColor={colors.brand.primary}
                colors={[colors.brand.primary]}
              />
            }
            renderSectionHeader={({ section: { title } }) => (
              <Text
                className="mb-2 mt-2 text-xs font-bold uppercase tracking-wider"
                style={{ color: colors.text.muted }}
              >
                {title}
              </Text>
            )}
            renderItem={({ item }) => (
              <NotificationCard
                notification={item}
                onPress={() => handleSelectNotification(item)}
              />
            )}
            ListEmptyComponent={
              <View className="mt-4 rounded-2xl border border-[#E8EAED] bg-white">
                <EmptyState
                  icon="notifications-off-outline"
                  title={
                    filter === 'unread'
                      ? 'No unread notifications'
                      : 'No notifications'
                  }
                  description={
                    filter === 'unread'
                      ? 'All security notifications have been reviewed.'
                      : 'New alerts will appear here.'
                  }
                />
              </View>
            }
            ListFooterComponent={
              <Text
                className="mt-2 text-center text-[11px] font-medium"
                style={{ color: colors.text.muted }}
              >
                LIVE NOTIFICATIONS · SOCKET.IO & BACKEND ALERTS
              </Text>
            }
          />
        )}
      </View>
    </View>
  );
}
