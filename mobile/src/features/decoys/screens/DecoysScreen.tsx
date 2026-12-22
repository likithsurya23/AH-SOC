import React, { useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  RefreshControl,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { LoadingIndicator } from '@/components/feedback/LoadingIndicator';
import { getApiErrorMessage } from '@/services/api/api-error';
import { colors } from '@/theme';
import { DecoyCard } from '../components/DecoyCard';
import { DecoysHeader } from '../components/DecoysHeader';
import { DecoySummaryCard } from '../components/DecoySummaryCard';
import { useDecoys } from '../hooks/useDecoys';

export function DecoysScreen() {
  const insets = useSafeAreaInsets();
  const { decoys, summary, loading, refreshing, error, refresh, createDecoy } =
    useDecoys();
  const [modalOpen, setModalOpen] = useState(false);
  const [decoyId, setDecoyId] = useState('');
  const [name, setName] = useState('');
  const [serviceType, setServiceType] = useState<'ssh' | 'http' | 'database'>('ssh');
  const [port, setPort] = useState('2222');
  const [submitting, setSubmitting] = useState(false);

  const handleCreate = async () => {
    const parsedPort = Number(port);
    if (!decoyId.trim() || !name.trim() || !Number.isInteger(parsedPort)) {
      Alert.alert('Validation Error', 'Enter a valid Decoy ID, Name, and Port.');
      return;
    }
    try {
      setSubmitting(true);
      await createDecoy({
        decoyId: decoyId.trim().toLowerCase(),
        name: name.trim(),
        serviceType,
        port: parsedPort,
      });
      setModalOpen(false);
      setDecoyId('');
      setName('');
    } catch (err) {
      Alert.alert('Failed to Register Decoy', getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View
      className="flex-1"
      style={{ backgroundColor: colors.background.primary }}
    >
      <StatusBar style="light" />
      <DecoysHeader
        title="Decoy Management"
        onAddPress={() => setModalOpen(true)}
      />

      {loading && decoys.length === 0 ? (
        <LoadingIndicator message="Loading decoy services..." />
      ) : error && decoys.length === 0 ? (
        <View className="px-5 py-6">
          <ErrorState message={error} onRetry={refresh} />
        </View>
      ) : (
        <View className="flex-1 px-5 pt-4">
          <DecoySummaryCard summary={summary} />

          <FlatList
            data={decoys}
            keyExtractor={(item) => item.id}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{
              paddingTop: 14,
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
            renderItem={({ item }) => (
              <DecoyCard
                decoy={item}
                onPress={() => {
                  console.log('[Decoys] Decoy card pressed:', item.id);
                  router.push(`/(protected)/decoys/${item.id}`);
                }}
              />
            )}
            ListEmptyComponent={
              <View className="rounded-2xl border border-[#E8EAED] bg-white">
                <EmptyState
                  icon="server-outline"
                  title="No decoy services configured"
                  description="Tap + to register and provision a honeypot decoy."
                />
              </View>
            }
            ListFooterComponent={
              <Text
                className="mt-2 text-center text-[11px] font-medium"
                style={{ color: colors.text.muted }}
              >
                LIVE DECOY REGISTRY · SYNCED WITH BACKEND HEARTBEATS
              </Text>
            }
          />
        </View>
      )}

      <Modal
        visible={modalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setModalOpen(false)}
      >
        <View className="flex-1 items-center justify-center bg-black/50 px-5">
          <View className="w-full rounded-2xl bg-white p-5">
            <Text
              className="text-base font-bold"
              style={{ color: colors.text.primary }}
            >
              Register Honeypot Decoy
            </Text>
            <TextInput
              value={decoyId}
              onChangeText={setDecoyId}
              placeholder="Decoy ID (e.g. decoy-ssh-02)"
              autoCapitalize="none"
              className="mt-3 rounded-xl border border-[#E5E7EB] px-3 py-2.5 text-sm"
            />
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Display Name (e.g. SSH Lab 02)"
              className="mt-2.5 rounded-xl border border-[#E5E7EB] px-3 py-2.5 text-sm"
            />
            <View className="mt-2.5 flex-row gap-2">
              {(['ssh', 'http', 'database'] as const).map((svc) => (
                <TouchableOpacity
                  key={svc}
                  onPress={() => {
                    setServiceType(svc);
                    setPort(svc === 'http' ? '8080' : svc === 'database' ? '3306' : '2222');
                  }}
                  className="flex-1 items-center rounded-xl border py-2"
                  style={{
                    borderColor:
                      serviceType === svc ? colors.brand.primary : '#E5E7EB',
                    backgroundColor:
                      serviceType === svc ? '#FEF2F2' : '#FFFFFF',
                  }}
                >
                  <Text
                    className="text-xs font-bold uppercase"
                    style={{
                      color:
                        serviceType === svc
                          ? colors.brand.primary
                          : colors.text.secondary,
                    }}
                  >
                    {svc}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              value={port}
              onChangeText={setPort}
              placeholder="Port"
              keyboardType="number-pad"
              className="mt-2.5 rounded-xl border border-[#E5E7EB] px-3 py-2.5 text-sm"
            />
            <View className="mt-4 flex-row gap-2.5">
              <TouchableOpacity
                onPress={() => setModalOpen(false)}
                className="flex-1 items-center rounded-xl border border-[#E5E7EB] py-2.5"
              >
                <Text
                  className="text-xs font-bold"
                  style={{ color: colors.text.secondary }}
                >
                  Cancel
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                disabled={submitting}
                onPress={() => void handleCreate()}
                className="flex-1 items-center rounded-xl py-2.5"
                style={{ backgroundColor: colors.brand.primary }}
              >
                <Text className="text-xs font-bold text-white">
                  {submitting ? 'Creating...' : 'Create Decoy'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}
