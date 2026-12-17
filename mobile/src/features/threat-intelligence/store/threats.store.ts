import apiClient from '@/services/api/client';
import type {
  IOCType,
  ReviewStatus,
  ThreatIndicator,
} from '../types/threat.types';

type Listener = () => void;

interface BackendIndicator {
  indicatorId: string;
  value: string;
  type: 'ip' | 'domain' | 'url' | 'hash';
  reviewStatus: 'pending' | 'approved' | 'rejected';
  sourceService: 'ssh' | 'http' | 'database';
  occurrenceCount: number;
  firstSeenAt: string;
  lastSeenAt: string;
  reviewNotes?: string;
  evidenceRefs?: Array<{
    sessionId?: { sessionId?: string } | string;
    eventId?: { eventId?: string } | string;
    capturedExcerpt?: string;
  }>;
}

let indicatorsState: ThreatIndicator[] = [];
const listeners = new Set<Listener>();

function notify() {
  listeners.forEach((listener) => listener());
}

function mapType(t: BackendIndicator['type']): IOCType {
  if (t === 'ip') return 'IP';
  if (t === 'domain') return 'Domain';
  if (t === 'url') return 'URL';
  return 'Hash';
}

function mapReviewStatus(s: BackendIndicator['reviewStatus']): ReviewStatus {
  if (s === 'approved') return 'Approved';
  if (s === 'rejected') return 'Rejected';
  return 'Pending';
}

function mapService(s: BackendIndicator['sourceService']): ThreatIndicator['sourceService'] {
  if (s === 'ssh') return 'SSH';
  if (s === 'http') return 'HTTP';
  return 'Database';
}

export function mapBackendIndicator(raw: BackendIndicator): ThreatIndicator {
  const firstRef = raw.evidenceRefs?.[0];
  const sessionId =
    typeof firstRef?.sessionId === 'object' && firstRef?.sessionId
      ? firstRef.sessionId.sessionId || ''
      : String(firstRef?.sessionId || '');
  const eventId =
    typeof firstRef?.eventId === 'object' && firstRef?.eventId
      ? firstRef.eventId.eventId || ''
      : String(firstRef?.eventId || '');

  return {
    id: raw.indicatorId,
    value: raw.value,
    type: mapType(raw.type),
    reviewStatus: mapReviewStatus(raw.reviewStatus),
    sourceService: mapService(raw.sourceService),
    firstSeen: new Date(raw.firstSeenAt).toLocaleString(),
    lastSeen: new Date(raw.lastSeenAt).toLocaleString(),
    observedAt: new Date(raw.lastSeenAt).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    }),
    occurrenceCount: raw.occurrenceCount ?? 1,
    sessionId,
    eventId,
    capturedInteraction: firstRef?.capturedExcerpt || 'No excerpt recorded',
    analystNotes: raw.reviewNotes || '',
  };
}

export function subscribeThreats(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getIndicatorsSnapshot(): ThreatIndicator[] {
  return indicatorsState;
}

export function getIndicatorById(id: string): ThreatIndicator | undefined {
  return indicatorsState.find((item) => item.id === id);
}

export async function fetchIndicatorsFromServer(): Promise<ThreatIndicator[]> {
  const { data } = await apiClient.get<{ indicators: BackendIndicator[] }>(
    '/threats/indicators',
    { params: { limit: 100 } }
  );
  indicatorsState = data.indicators.map(mapBackendIndicator);
  notify();
  return indicatorsState;
}

export async function fetchIndicatorDetailsFromServer(
  id: string
): Promise<ThreatIndicator> {
  const { data } = await apiClient.get<{ indicator: BackendIndicator }>(
    `/threats/indicators/${encodeURIComponent(id)}`
  );
  const mapped = mapBackendIndicator(data.indicator);
  const exists = indicatorsState.some((i) => i.id === mapped.id);
  indicatorsState = exists
    ? indicatorsState.map((i) => (i.id === mapped.id ? mapped : i))
    : [mapped, ...indicatorsState];
  notify();
  return mapped;
}

export async function updateIndicatorReview(
  id: string,
  reviewStatus: ReviewStatus,
  analystNotes: string
): Promise<void> {
  const backendStatus = reviewStatus.toLowerCase() as 'approved' | 'rejected';
  await apiClient.patch(`/threats/indicators/${encodeURIComponent(id)}/review`, {
    reviewStatus: backendStatus,
    reviewNotes: analystNotes,
  });
  indicatorsState = indicatorsState.map((item) =>
    item.id === id ? { ...item, reviewStatus, analystNotes } : item
  );
  notify();
}

export async function fetchRuleDraftFromServer(
  id: string,
  format: 'snort' | 'yara'
): Promise<{
  format: 'snort' | 'yara';
  applicable: boolean;
  ruleContent: string | null;
  reason?: string;
}> {
  const { data } = await apiClient.get<{
    format: 'snort' | 'yara';
    applicable: boolean;
    ruleContent: string | null;
    reason?: string;
  }>(`/threats/indicators/${encodeURIComponent(id)}/rules`, {
    params: { format },
  });
  return data;
}
