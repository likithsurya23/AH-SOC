import { useCallback, useEffect, useState } from 'react';
import apiClient from '@/services/api/client';
import { getApiErrorMessage } from '@/services/api/api-error';
import { useSocketSync } from '@/services/socket/SocketProvider';
import type {
  ResponderModeLabel,
  SessionDetail,
  SessionInteraction,
  ValidationOutcome,
} from '../types/session.types';

interface BackendSessionDetail {
  sessionId: string;
  serviceType: 'ssh' | 'http' | 'database';
  sourceIp: string;
  status: 'ACTIVE' | 'COMPLETED' | 'INTERRUPTED';
  interactionCount: number;
  durationMs: number;
  startedAt: string;
  decoyId?: { name?: string } | string | null;
}

interface BackendEvent {
  eventId: string;
  serviceType: 'ssh' | 'http' | 'database';
  timestamp: string;
  responderMode: 'rule_based' | 'llm_no_validation' | 'llm_with_validation';
  finalResponse?: string;
  validation?: {
    checked?: boolean;
    status?: 'passed' | 'failed' | 'not_applicable';
  };
  fallback?: {
    triggered?: boolean;
  };
  ssh?: {
    command?: string;
    terminalOutput?: string;
  };
  http?: {
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'HEAD';
    path?: string;
    statusCode?: number;
  };
  database?: {
    query?: string;
    simulatedResult?: string;
  };
}

function mapResponderLabel(mode: BackendEvent['responderMode']): ResponderModeLabel {
  if (mode === 'llm_with_validation') return 'Validated LLM';
  if (mode === 'llm_no_validation') return 'LLM';
  return 'Rule-based';
}

function mapValidationOutcome(evt: BackendEvent): ValidationOutcome {
  if (evt.fallback?.triggered || evt.validation?.status === 'failed') return 'Fallback';
  if (evt.validation?.status === 'passed') return 'Passed';
  return 'N/A';
}

function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
}

function mapEvent(evt: BackendEvent): SessionInteraction {
  const ts = new Date(evt.timestamp);
  const timeStr = Number.isNaN(ts.getTime())
    ? evt.timestamp
    : ts.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  if (evt.serviceType === 'ssh') {
    return {
      id: evt.eventId,
      kind: 'ssh',
      timestamp: timeStr,
      command: evt.ssh?.command || '',
      response: evt.ssh?.terminalOutput || evt.finalResponse || '',
      responderMode: mapResponderLabel(evt.responderMode),
      validationOutcome: mapValidationOutcome(evt),
    };
  }

  if (evt.serviceType === 'http') {
    return {
      id: evt.eventId,
      kind: 'http',
      timestamp: timeStr,
      method: evt.http?.method || 'GET',
      path: evt.http?.path || '/',
      statusCode: evt.http?.statusCode ?? 200,
    };
  }

  return {
    id: evt.eventId,
    kind: 'database',
    timestamp: timeStr,
    query: evt.database?.query || '',
    response: evt.database?.simulatedResult || evt.finalResponse || '',
  };
}

export function useSessionDetails(sessionId: string) {
  const [session, setSession] = useState<SessionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSession = useCallback(async () => {
    try {
      setError(null);
      setLoading(true);
      const [sessRes, evtRes] = await Promise.all([
        apiClient.get<{ session: BackendSessionDetail }>(
          `/sessions/${encodeURIComponent(sessionId)}`
        ),
        apiClient.get<{ events: BackendEvent[] }>(
          `/sessions/${encodeURIComponent(sessionId)}/events`,
          { params: { limit: 100 } }
        ),
      ]);

      const raw = sessRes.data.session;
      const started = new Date(raw.startedAt);
      const elapsedMs =
        raw.status === 'ACTIVE'
          ? Math.max(0, Date.now() - started.getTime())
          : raw.durationMs ?? 0;
      const service =
        raw.serviceType === 'ssh'
          ? 'SSH'
          : raw.serviceType === 'http'
            ? 'HTTP'
            : 'Database';
      const serviceName =
        typeof raw.decoyId === 'object' && raw.decoyId?.name
          ? raw.decoyId.name
          : `${service} Honeypot`;

      setSession({
        id: raw.sessionId,
        service,
        serviceName,
        sourceIp: raw.sourceIp,
        status: raw.status === 'ACTIVE' ? 'Active' : 'Completed',
        interactionCount: raw.interactionCount ?? 0,
        duration: formatDuration(elapsedMs),
        startTime: Number.isNaN(started.getTime())
          ? raw.startedAt
          : started.toLocaleString(),
        interactions: evtRes.data.events.map(mapEvent),
      });
    } catch (err) {
      setError(getApiErrorMessage(err));
      setSession(null);
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  useSocketSync(
    ['event:ingested', 'session:closed'],
    (payload) => {
      const data = payload as { sessionId?: string } | undefined;
      if (!data?.sessionId || data.sessionId === sessionId) {
        void loadSession();
      }
    },
    () => {
      void loadSession();
    }
  );

  return {
    session,
    loading,
    error,
    reload: loadSession,
  };
}
