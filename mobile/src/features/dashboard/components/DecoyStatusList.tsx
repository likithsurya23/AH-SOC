import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';
import type { DecoyService, DecoyStatus } from '../types/dashboard.types';

const DECOY_STATUS_META: Record<
  DecoyStatus,
  { label: string; variant: BadgeVariant }
> = {
  online: { label: 'Online', variant: 'success' },
  degraded: { label: 'Degraded', variant: 'warning' },
  offline: { label: 'Offline', variant: 'critical' },
  'not-configured': { label: 'Not Configured', variant: 'neutral' },
};

interface DecoyStatusListProps {
  decoys: DecoyService[];
}

export function DecoyStatusList({ decoys }: DecoyStatusListProps) {
  const handleInspect = (decoy: DecoyService) => {
    console.log('[Dashboard] Decoy card pressed:', decoy.name, decoy.status);
    router.push('/(protected)/decoys');
  };

  return (
    <View className="mt-5">
      <View className="mb-3 flex-row items-center justify-between">
        <Text
          className="text-base font-bold"
          style={{ color: colors.text.primary }}
        >
          Decoy Network
        </Text>
        <Text className="text-[11px]" style={{ color: colors.text.muted }}>
          {decoys.length} services
        </Text>
      </View>

      {decoys.map((decoy) => {
        const meta = DECOY_STATUS_META[decoy.status];
        return (
          <TouchableOpacity
            key={decoy.id}
            activeOpacity={0.85}
            onPress={() => handleInspect(decoy)}
            className="mb-3"
            accessibilityRole="button"
          >
            <Card
              className="p-4"
              style={{
                borderColor: colors.border.light,
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.04,
                shadowRadius: 8,
                elevation: 2,
              }}
            >
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center">
                  <View
                    className="mr-3 h-10 w-10 items-center justify-center rounded-xl"
                    style={{ backgroundColor: colors.background.primary }}
                  >
                    <Ionicons
                      name={decoy.icon}
                      size={20}
                      color={colors.text.primary}
                    />
                  </View>
                  <View>
                    <Text
                      className="text-sm font-bold"
                      style={{ color: colors.text.primary }}
                    >
                      {decoy.name}
                    </Text>
                    <Text
                      className="mt-0.5 text-[11px]"
                      style={{ color: colors.text.muted }}
                    >
                      {decoy.protocol} · Port {decoy.port}
                    </Text>
                  </View>
                </View>

                <Badge label={meta.label} variant={meta.variant} />
              </View>

              <View
                className="mt-3 flex-row items-center justify-between border-t pt-3"
                style={{ borderTopColor: colors.border.light }}
              >
                <Text
                  className="text-xs"
                  style={{ color: colors.text.secondary }}
                >
                  Active sessions:{' '}
                  <Text className="font-bold">{decoy.activeSessions}</Text>
                </Text>

                <View className="flex-row items-center">
                  <Text
                    className="text-xs"
                    style={{ color: colors.text.secondary }}
                  >
                    Interactions:{' '}
                    <Text className="font-bold">
                      {decoy.capturedInteractions}
                    </Text>
                  </Text>
                  <Ionicons
                    name="chevron-forward"
                    size={14}
                    color={colors.text.muted}
                    style={{ marginLeft: 6 }}
                  />
                </View>
              </View>
            </Card>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
