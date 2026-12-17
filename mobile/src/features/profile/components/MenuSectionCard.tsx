import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';
import type { MenuItem, MoreSectionSlug } from '../types/profile.types';

interface MenuSectionCardProps {
  title: string;
  items: MenuItem[];
  onSelect: (slug: MoreSectionSlug) => void;
}

export function MenuSectionCard({
  title,
  items,
  onSelect,
}: MenuSectionCardProps) {
  return (
    <View className="mt-5">
      <Text
        className="mb-2 text-xs font-bold uppercase tracking-wider"
        style={{ color: colors.text.muted }}
      >
        {title}
      </Text>

      <Card
        className="p-1"
        style={{
          borderColor: colors.border.light,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.04,
          shadowRadius: 8,
          elevation: 2,
        }}
      >
        {items.map((item, index) => {
          const isLast = index === items.length - 1;
          return (
            <TouchableOpacity
              key={item.id}
              activeOpacity={0.75}
              onPress={() => onSelect(item.id)}
              className={`flex-row items-center p-3.5 ${
                isLast ? '' : 'border-b'
              }`}
              style={
                isLast ? undefined : { borderBottomColor: colors.border.light }
              }
              accessibilityRole="button"
            >
              <View
                className="mr-3 h-10 w-10 items-center justify-center rounded-xl"
                style={{ backgroundColor: colors.background.primary }}
              >
                <Ionicons
                  name={item.icon}
                  size={19}
                  color={colors.brand.primary}
                />
              </View>

              <View className="flex-1 pr-2">
                <Text
                  className="text-sm font-semibold"
                  style={{ color: colors.text.primary }}
                >
                  {item.title}
                </Text>
                <Text
                  className="mt-0.5 text-xs"
                  style={{ color: colors.text.muted }}
                >
                  {item.subtitle}
                </Text>
              </View>

              <Ionicons
                name="chevron-forward"
                size={17}
                color={colors.text.muted}
              />
            </TouchableOpacity>
          );
        })}
      </Card>
    </View>
  );
}
