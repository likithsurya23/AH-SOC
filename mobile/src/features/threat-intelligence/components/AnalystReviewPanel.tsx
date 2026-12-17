import React, { useEffect, useState } from 'react';
import { Alert, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';
import type { ReviewStatus } from '../types/threat.types';

interface AnalystReviewPanelProps {
  currentStatus: ReviewStatus;
  initialNotes: string;
  onConfirmReview: (status: ReviewStatus, notes: string) => void;
}

export function AnalystReviewPanel({
  currentStatus,
  initialNotes,
  onConfirmReview,
}: AnalystReviewPanelProps) {
  const [notes, setNotes] = useState(initialNotes);

  useEffect(() => {
    setNotes(initialNotes);
  }, [initialNotes]);

  const promptConfirmation = (nextStatus: 'Approved' | 'Rejected') => {
    console.log('[IndicatorDetails] Review action pressed:', nextStatus);
    const actionLabel = nextStatus === 'Approved' ? 'Approve' : 'Reject';
    Alert.alert(
      `${actionLabel} Candidate Indicator`,
      `Are you sure you want to mark this indicator as ${nextStatus}?`,
      [
        {
          text: 'Cancel',
          style: 'cancel',
          onPress: () => console.log('[IndicatorDetails] Review action cancelled'),
        },
        {
          text: actionLabel,
          style: nextStatus === 'Rejected' ? 'destructive' : 'default',
          onPress: () => {
            console.log('[IndicatorDetails] Confirmed status change:', nextStatus);
            onConfirmReview(nextStatus, notes.trim());
          },
        },
      ]
    );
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
      <Text
        className="text-sm font-bold"
        style={{ color: colors.text.primary }}
      >
        Administrator Review
      </Text>

      <Text
        className="mt-1 text-xs"
        style={{ color: colors.text.muted }}
      >
        Current status: {currentStatus}
      </Text>

      <Text
        className="mb-1.5 mt-3 text-xs font-semibold"
        style={{ color: colors.text.secondary }}
      >
        Review Notes
      </Text>
      <TextInput
        value={notes}
        onChangeText={setNotes}
        multiline
        numberOfLines={3}
        textAlignVertical="top"
        placeholder="Add administrator verification notes..."
        placeholderTextColor={colors.text.muted}
        className="min-h-[84px] rounded-xl border p-3 text-xs"
        style={{
          borderColor: colors.border.light,
          backgroundColor: colors.background.primary,
          color: colors.text.primary,
        }}
      />

      <View className="mt-4 flex-row gap-3">
        <TouchableOpacity
          onPress={() => promptConfirmation('Approved')}
          className="h-11 flex-1 flex-row items-center justify-center rounded-xl"
          style={{ backgroundColor: colors.status.success }}
          accessibilityRole="button"
        >
          <Ionicons
            name="checkmark-circle-outline"
            size={17}
            color={colors.text.inverse}
          />
          <Text className="ml-1.5 text-xs font-bold text-white">Approve</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => promptConfirmation('Rejected')}
          className="h-11 flex-1 flex-row items-center justify-center rounded-xl border"
          style={{
            borderColor: colors.brand.primary,
            backgroundColor: '#FEF2F2',
          }}
          accessibilityRole="button"
        >
          <Ionicons
            name="close-circle-outline"
            size={17}
            color={colors.brand.primary}
          />
          <Text
            className="ml-1.5 text-xs font-bold"
            style={{ color: colors.brand.primary }}
          >
            Reject
          </Text>
        </TouchableOpacity>
      </View>
    </Card>
  );
}
