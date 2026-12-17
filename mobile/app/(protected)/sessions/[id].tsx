import { useLocalSearchParams } from 'expo-router';
import { SessionDetailsScreen } from '@/features/sessions';

export default function SessionDetailsRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();

  return <SessionDetailsScreen sessionId={typeof id === 'string' ? id : ''} />;
}
