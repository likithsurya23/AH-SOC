import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ErrorState } from '@/components/feedback/ErrorState';
import { LoadingIndicator } from '@/components/feedback/LoadingIndicator';
import { colors } from '@/theme';
import { DecoyControlPanel } from '../components/DecoyControlPanel';
import { DecoyDetailsSummary } from '../components/DecoyDetailsSummary';
import { DecoysHeader } from '../components/DecoysHeader';
import { useDecoyDetails } from '../hooks/useDecoyDetails';

interface DecoyDetailsScreenProps {
  decoyId: string;
}

export function DecoyDetailsScreen({ decoyId }: DecoyDetailsScreenProps) {
  const insets = useSafeAreaInsets();
  const {
    decoy,
    loading,
    actionLoading,
    error,
    reload,
    executeLifecycle,
    deleteDecoy,
  } = useDecoyDetails(decoyId);

  const handleDelete = async () => {
    await deleteDecoy();
    router.back();
  };

  return (
    <View
      className="flex-1"
      style={{ backgroundColor: colors.background.primary }}
    >
      <StatusBar style="light" />
      <DecoysHeader title="Decoy Details" />

      {loading ? (
        <LoadingIndicator message="Loading decoy details..." />
      ) : error || !decoy ? (
        <View className="px-5 py-6">
          <ErrorState
            message={error || 'Decoy service not found.'}
            onRetry={reload}
          />
        </View>
      ) : (
        <ScrollView
          className="flex-1"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: 20,
            paddingTop: 16,
            paddingBottom: Math.max(insets.bottom, 16) + 20,
          }}
        >
          <DecoyDetailsSummary decoy={decoy} />
          <DecoyControlPanel
            decoy={decoy}
            actionLoading={actionLoading}
            onLifecycleAction={executeLifecycle}
            onDelete={handleDelete}
          />

          <Text
            className="mt-6 text-center text-[11px] font-medium"
            style={{ color: colors.text.muted }}
          >
            LIVE DECOY TELEMETRY · REMOTE RUNTIME ORCHESTRATION ENABLED
          </Text>
        </ScrollView>
      )}
    </View>
  );
}
