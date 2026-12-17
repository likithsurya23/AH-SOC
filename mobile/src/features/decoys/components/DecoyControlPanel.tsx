import React from 'react';
import { Alert, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';
import type { DecoyItem } from '../types/decoy.types';

interface DecoyControlPanelProps {
  decoy: DecoyItem;
}

export function DecoyControlPanel({ decoy }: DecoyControlPanelProps) {
  const controlsEnabled = decoy.backendControlSupported;

  const handleLifecycleAction = (action: 'Start' | 'Stop' | 'Restart') => {
    console.log('[Decoys] Lifecycle button pressed:', decoy.id, action);
    if (!controlsEnabled) return;

    Alert.alert(
      `${action} ${decoy.name}`,
      `Confirm ${action.toLowerCase()} operation for ${decoy.id}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: action,
          style: action === 'Stop' ? 'destructive' : 'default',
          onPress: () => {
            console.log('[Decoys] Confirmed lifecycle action:', action);
          },
        },
      ]
    );
  };

  return (
    <View>
      {/* Lifecycle Controls */}
      <Card
        className="mt-4 p-4"
        style={{
          borderColor: colors.border.light,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.04,
          shadowRadius: 8,
          elevation: 2,
        }}
      >
        <Text
          className="text-sm font-bold"
          style={{ color: colors.text.primary }}
        >
          Service Controls
        </Text>

        {!controlsEnabled ? (
          <View
            className="mt-2.5 rounded-xl border px-3 py-2.5"
            style={{
              backgroundColor: '#FFFBEB',
              borderColor: '#FDE68A',
            }}
          >
            <Text className="text-xs font-medium" style={{ color: '#92400E' }}>
              Start, Stop, and Restart controls are disabled until backend
              orchestration endpoints are connected.
            </Text>
          </View>
        ) : null}

        <View className="mt-3 flex-row gap-2.5">
          {(
            [
              { label: 'Start', icon: 'play-outline' },
              { label: 'Stop', icon: 'stop-outline' },
              { label: 'Restart', icon: 'refresh-outline' },
            ] as const
          ).map((btn) => (
            <TouchableOpacity
              key={btn.label}
              disabled={!controlsEnabled}
              onPress={() => handleLifecycleAction(btn.label)}
              className="h-11 flex-1 flex-row items-center justify-center rounded-xl border"
              style={{
                borderColor: controlsEnabled
                  ? colors.brand.primary
                  : colors.border.light,
                backgroundColor: controlsEnabled
                  ? '#FEF2F2'
                  : colors.background.primary,
                opacity: controlsEnabled ? 1 : 0.55,
              }}
              accessibilityRole="button"
              accessibilityState={{ disabled: !controlsEnabled }}
            >
              <Ionicons
                name={btn.icon}
                size={15}
                color={
                  controlsEnabled ? colors.brand.primary : colors.text.muted
                }
              />
              <Text
                className="ml-1.5 text-xs font-bold"
                style={{
                  color: controlsEnabled
                    ? colors.brand.primary
                    : colors.text.muted,
                }}
              >
                {btn.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </Card>

      {/* Supported Configuration Fields */}
      <Card
        className="mt-4 p-4"
        style={{
          borderColor: colors.border.light,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.04,
          shadowRadius: 8,
          elevation: 2,
        }}
      >
        <Text
          className="mb-2 text-sm font-bold"
          style={{ color: colors.text.primary }}
        >
          Service Configuration
        </Text>

        {decoy.configFields.map((field, index) => {
          const isLast = index === decoy.configFields.length - 1;
          return (
            <View
              key={field.label}
              className={`py-2.5 ${isLast ? '' : 'border-b'}`}
              style={
                isLast ? undefined : { borderBottomColor: colors.border.light }
              }
            >
              <Text
                className="text-[11px] font-semibold uppercase"
                style={{ color: colors.text.muted }}
              >
                {field.label}
              </Text>
              <Text
                className="mt-0.5 text-xs font-semibold"
                style={{ color: colors.text.primary }}
              >
                {field.value}
              </Text>
            </View>
          );
        })}
      </Card>
    </View>
  );
}
