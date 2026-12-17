import type { ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

interface CardProps {
  children: ReactNode;
  className?: string;
  style?: StyleProp<ViewStyle>;
}

export function Card({ children, className = 'p-4', style }: CardProps) {
  return (
    <View
      className={`rounded-2xl border border-slate-200 bg-white ${className}`}
      style={style}
    >
      {children}
    </View>
  );
}
