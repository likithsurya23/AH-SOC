import React from 'react';
import {
  Alert,
  Platform,
  Share,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';
import type { ThreatIndicator } from '../types/threat.types';

const MONO_FONT = Platform.OS === 'ios' ? 'Menlo' : 'monospace';

interface RuleDraftCardProps {
  indicator: ThreatIndicator;
}

export function RuleDraftCard({ indicator }: RuleDraftCardProps) {
  const draft = indicator.ruleDraft;

  const handleExport = async () => {
    if (!draft) return;
    console.log('[IndicatorDetails] Export rule draft pressed:', indicator.id, draft.format);
    try {
      await Share.share({
        title: `${draft.format} Draft Rule - ${indicator.id}`,
        message: draft.content,
      });
    } catch {
      Alert.alert('Export Failed', 'Unable to share the rule draft.');
    }
  };

  return (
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
      <View className="flex-row items-center justify-between">
        <Text
          className="text-sm font-bold"
          style={{ color: colors.text.primary }}
        >
          Detection Rule Draft
        </Text>
        {draft ? <Badge label={`${draft.format} Draft`} variant="info" /> : null}
      </View>

      {!draft ? (
        <Text
          className="mt-2.5 text-xs"
          style={{ color: colors.text.muted }}
        >
          No rule draft generated for this indicator.
        </Text>
      ) : (
        <View>
          <View
            className="mt-3 rounded-xl p-3.5"
            style={{ backgroundColor: '#0F172A' }}
          >
            <Text
              selectable
              className="text-xs leading-5"
              style={{ color: '#E2E8F0', fontFamily: MONO_FONT }}
            >
              {draft.content}
            </Text>
          </View>

          <View className="mt-3 flex-row items-center justify-between">
            <Text
              className="flex-1 pr-2 text-[11px]"
              style={{ color: colors.text.muted }}
            >
              Draft requires administrator approval before deployment.
            </Text>

            <TouchableOpacity
              onPress={handleExport}
              className="flex-row items-center rounded-xl border px-3 py-2"
              style={{ borderColor: colors.border.light }}
              accessibilityRole="button"
            >
              <Ionicons
                name="share-outline"
                size={15}
                color={colors.text.primary}
              />
              <Text
                className="ml-1.5 text-xs font-semibold"
                style={{ color: colors.text.primary }}
              >
                Export
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </Card>
  );
}
