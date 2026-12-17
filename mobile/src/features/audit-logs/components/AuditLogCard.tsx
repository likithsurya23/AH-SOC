import React, { type ComponentProps } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';
import type { AuditCategory, AuditLogRecord } from '../types/audit.types';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

const CATEGORY_META: Record<
  AuditCategory,
  { icon: IoniconName; iconColor: string; bgColor: string }
> = {
  Authentication: {
    icon: 'key-outline',
    iconColor: '#2563EB',
    bgColor: '#EFF6FF',
  },
  Decoys: {
    icon: 'server-outline',
    iconColor: '#D71920',
    bgColor: '#FEF2F2',
  },
  Configuration: {
    icon: 'options-outline',
    iconColor: '#7C3AED',
    bgColor: '#F5F3FF',
  },
  'IOC Review': {
    icon: 'shield-checkmark-outline',
    iconColor: '#D97706',
    bgColor: '#FFFBEB',
  },
};

interface AuditLogCardProps {
  record: AuditLogRecord;
  expanded: boolean;
  onToggle: () => void;
}

export function AuditLogCard({
  record,
  expanded,
  onToggle,
}: AuditLogCardProps) {
  const meta = CATEGORY_META[record.category];

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onToggle}
      className="mb-3"
      accessibilityRole="button"
    >
      <Card
        className="p-4"
        style={{
          borderColor: expanded ? '#FECACA' : colors.border.light,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.04,
          shadowRadius: 8,
          elevation: 2,
        }}
      >
        <View className="flex-row items-start">
          <View
            className="mr-3 h-10 w-10 items-center justify-center rounded-xl"
            style={{ backgroundColor: meta.bgColor }}
          >
            <Ionicons name={meta.icon} size={19} color={meta.iconColor} />
          </View>

          <View className="flex-1 pr-2">
            <View className="flex-row items-center justify-between">
              <Text
                className="flex-1 pr-2 text-sm font-bold"
                style={{ color: colors.text.primary }}
              >
                {record.actionTitle}
              </Text>
              <Badge
                label={record.outcome}
                variant={record.outcome === 'Success' ? 'success' : 'critical'}
              />
            </View>

            <Text
              className="mt-1 text-xs leading-5"
              style={{ color: colors.text.secondary }}
            >
              {record.description}
            </Text>

            <View className="mt-2 flex-row items-center justify-between">
              <Text
                className="text-[11px]"
                style={{ color: colors.text.muted }}
              >
                {record.timestamp}
              </Text>
              <Ionicons
                name={expanded ? 'chevron-up' : 'chevron-down'}
                size={15}
                color={colors.text.muted}
              />
            </View>
          </View>
        </View>

        {expanded ? (
          <View
            className="mt-3 rounded-xl border p-3"
            style={{
              backgroundColor: colors.background.primary,
              borderColor: colors.border.light,
            }}
          >
            <View className="flex-row justify-between pb-1.5">
              <Text className="text-[11px]" style={{ color: colors.text.muted }}>
                Audit ID
              </Text>
              <Text
                className="text-[11px] font-bold"
                style={{ color: colors.text.primary }}
              >
                {record.id}
              </Text>
            </View>

            <View className="flex-row justify-between pb-1.5">
              <Text className="text-[11px]" style={{ color: colors.text.muted }}>
                Administrator
              </Text>
              <Text
                className="text-[11px] font-semibold"
                style={{ color: colors.text.primary }}
              >
                {record.administrator}
              </Text>
            </View>

            <View className="flex-row justify-between pb-1.5">
              <Text className="text-[11px]" style={{ color: colors.text.muted }}>
                Target Resource
              </Text>
              <Text
                className="text-[11px] font-bold"
                style={{ color: colors.text.primary }}
              >
                {record.targetResource}
              </Text>
            </View>

            <View className="flex-row justify-between">
              <Text className="text-[11px]" style={{ color: colors.text.muted }}>
                Outcome
              </Text>
              <Text
                className="text-[11px] font-bold"
                style={{
                  color:
                    record.outcome === 'Success'
                      ? colors.status.success
                      : colors.status.error,
                }}
              >
                {record.outcome}
              </Text>
            </View>

            {record.configChange ? (
              <View
                className="mt-2 border-t pt-2"
                style={{ borderTopColor: colors.border.light }}
              >
                <Text
                  className="text-[11px] font-semibold"
                  style={{ color: colors.text.secondary }}
                >
                  Configuration Change ({record.configChange.key})
                </Text>
                <Text
                  className="mt-0.5 text-[11px]"
                  style={{ color: colors.text.muted }}
                >
                  {record.configChange.previous} → {record.configChange.next}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </Card>
    </TouchableOpacity>
  );
}
