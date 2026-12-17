import { useLocalSearchParams } from 'expo-router';
import { MoreDetailScreen } from '@/features/profile';

export default function MoreDetailRoute() {
  const { section } = useLocalSearchParams<{ section: string }>();

  return (
    <MoreDetailScreen section={typeof section === 'string' ? section : ''} />
  );
}
