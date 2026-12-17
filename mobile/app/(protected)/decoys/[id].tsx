import { useLocalSearchParams } from 'expo-router';
import { DecoyDetailsScreen } from '@/features/decoys';

export default function DecoyDetailsRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();

  return <DecoyDetailsScreen decoyId={typeof id === 'string' ? id : ''} />;
}
