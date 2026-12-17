import React, { useRef } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { ErrorState } from '@/components/feedback/ErrorState';
import { LoadingIndicator } from '@/components/feedback/LoadingIndicator';
import { colors, gradients } from '@/theme';
import { InteractionTimeline } from '../components/InteractionTimeline';
import { SessionSummary } from '../components/SessionSummary';
import { useSessionDetails } from '../hooks/useSessionDetails';

interface SessionDetailsScreenProps {
  sessionId: string;
}

export function SessionDetailsScreen({ sessionId }: SessionDetailsScreenProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const { session, loading, error, reload } = useSessionDetails(sessionId);

  return (
    <View
      className="flex-1"
      style={{ backgroundColor: colors.background.primary }}
    >
      <StatusBar style="light" />

      {/* Compact Red Gradient Header */}
      <View
        className="w-full overflow-hidden"
        style={{
          backgroundColor: colors.brand.primary,
          paddingTop: Math.max(insets.top, 12) + 10,
          paddingBottom: 16,
          paddingHorizontal: 16,
        }}
      >
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Svg
            width={width}
            height={120}
            viewBox="0 0 400 120"
            preserveAspectRatio="none"
          >
            <Defs>
              <LinearGradient id="sesGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor={gradients.header[0]} />
                <Stop offset="60%" stopColor={gradients.header[1]} />
                <Stop offset="100%" stopColor={colors.brand.dark} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="400" height="120" fill="url(#sesGrad)" />
          </Svg>
        </View>

        <View className="flex-row items-center">
          <TouchableOpacity
            onPress={() => {
              console.log('[SessionDetails] Back button pressed');
              router.back();
            }}
            className="mr-3 h-9 w-9 items-center justify-center rounded-full"
            style={{ backgroundColor: 'rgba(255,255,255,0.18)' }}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons
              name="arrow-back"
              size={19}
              color={colors.text.inverse}
            />
          </TouchableOpacity>
          <View
            className="mr-2.5 h-8 w-8 items-center justify-center rounded-lg border"
            style={{
              backgroundColor: 'rgba(255,255,255,0.16)',
              borderColor: 'rgba(255,255,255,0.28)',
            }}
          >
            <Ionicons
              name="terminal-outline"
              size={16}
              color={colors.text.inverse}
            />
          </View>
          <Text className="text-xl font-bold text-white">Session Details</Text>
        </View>
      </View>

      {loading ? (
        <LoadingIndicator message="Loading session details..." />
      ) : error || !session ? (
        <View className="px-5 py-6">
          <ErrorState
            message={error || 'Session not found.'}
            onRetry={reload}
          />
        </View>
      ) : (
        <ScrollView
          ref={scrollRef}
          className="flex-1"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: 20,
            paddingTop: 16,
            paddingBottom: Math.max(insets.bottom, 16) + 20,
          }}
        >
          <SessionSummary session={session} />

          <InteractionTimeline
            session={session}
            onJumpToLatest={() => {
              console.log('[SessionDetails] Jump to latest pressed:', session.id);
              scrollRef.current?.scrollToEnd({ animated: true });
            }}
          />

          <Text
            className="mt-6 text-center text-[11px] font-medium"
            style={{ color: colors.text.muted }}
          >
            LIVE SESSION TIMELINE · SYNCED WITH BACKEND INGESTION
          </Text>
        </ScrollView>
      )}
    </View>
  );
}
