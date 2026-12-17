import type { HoneypotSession } from '@/features/monitoring/types/monitoring.types';

export type ResponderModeLabel = 'Rule-based' | 'LLM' | 'Validated LLM';
export type ValidationOutcome = 'Passed' | 'Fallback' | 'N/A';

export interface SSHInteraction {
  id: string;
  kind: 'ssh';
  timestamp: string;
  command: string;
  response: string;
  responderMode?: ResponderModeLabel;
  validationOutcome?: ValidationOutcome;
}

export interface HTTPInteraction {
  id: string;
  kind: 'http';
  timestamp: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'HEAD';
  path: string;
  statusCode: number;
}

export interface DatabaseInteraction {
  id: string;
  kind: 'database';
  timestamp: string;
  query: string;
  response: string;
}

export type SessionInteraction =
  | SSHInteraction
  | HTTPInteraction
  | DatabaseInteraction;

export interface SessionDetail extends HoneypotSession {
  interactions: SessionInteraction[];
}
