import { useLocalSearchParams } from 'expo-router';
import { IndicatorDetailsScreen } from '@/features/threat-intelligence';

export default function IndicatorDetailsRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();

  return (
    <IndicatorDetailsScreen indicatorId={typeof id === 'string' ? id : ''} />
  );
}
