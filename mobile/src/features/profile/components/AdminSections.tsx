import React, { useEffect, useState } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { useSocketSync } from '@/services/socket/SocketProvider';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import {
  fetchResponderConfigFromServer,
  getActiveResponderMode,
  setActiveResponderMode,
  subscribeResponderMode,
} from '@/features/ai-analysis/store/responder.store';
import type { ActiveResponderMode } from '@/features/ai-analysis/types/ai-analysis.types';
import { getApiErrorMessage } from '@/services/api/api-error';
import { colors } from '@/theme';

interface ResponderModeOption {
  id: string;
  name: ActiveResponderMode;
  description: string;
}

const RESPONDER_MODES: ResponderModeOption[] = [
  {
    id: 'rule-based',
    name: 'Rule-based responder',
    description:
      'Deterministic response engine using static protocol templates and predefined state rules.',
  },
  {
    id: 'llm-unvalidated',
    name: 'LLM without validation',
    description:
      'Adaptive language model responses without post-generation state consistency checks.',
  },
  {
    id: 'llm-validated',
    name: 'LLM with state validation',
    description:
      'Adaptive language model responses verified against honeypot state invariants with rule-based fallback.',
  },
];

export function ResponderConfigSection() {
  const [activeMode, setActiveMode] = useState<ActiveResponderMode>(() =>
    getActiveResponderMode()
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetchResponderConfigFromServer().catch(() => {});
    return subscribeResponderMode(() => {
      setActiveMode(getActiveResponderMode());
    });
  }, []);

  useSocketSync(
    ['responder:updated'],
    () => {
      void fetchResponderConfigFromServer().catch(() => {});
    },
    () => {
      void fetchResponderConfigFromServer().catch(() => {});
    }
  );

  const handleSelectMode = async (mode: ActiveResponderMode) => {
    if (saving || activeMode === mode) return;
    try {
      setSaving(true);
      setError(null);
      await setActiveResponderMode(mode);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View>
      {error ? (
        <View
          className="mb-4 rounded-xl border px-3.5 py-2.5"
          style={{
            backgroundColor: '#FEF2F2',
            borderColor: '#FECACA',
          }}
        >
          <Text className="text-xs font-medium" style={{ color: '#991B1B' }}>
            {error}
          </Text>
        </View>
      ) : null}

      {RESPONDER_MODES.map((mode) => {
        const isActive = activeMode === mode.name;
        return (
          <TouchableOpacity
            key={mode.id}
            activeOpacity={0.85}
            disabled={saving}
            onPress={() => void handleSelectMode(mode.name)}
            accessibilityRole="button"
          >
            <Card
              className="mb-3 p-4"
              style={{
                borderColor: isActive
                  ? colors.brand.primary
                  : colors.border.light,
              }}
            >
              <View className="flex-row items-center justify-between">
                <Text
                  className="flex-1 pr-2 text-sm font-bold"
                  style={{ color: colors.text.primary }}
                >
                  {mode.name}
                </Text>
                {isActive ? <Badge label="Active" variant="success" /> : null}
              </View>

              <Text
                className="mt-1.5 text-xs leading-5"
                style={{ color: colors.text.muted }}
              >
                {mode.description}
              </Text>
            </Card>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
