import apiClient from '@/services/api/client';
import type { ActiveResponderMode } from '../types/ai-analysis.types';

type Listener = () => void;

let activeMode: ActiveResponderMode = 'Rule-based responder';
const listeners = new Set<Listener>();

function notify() {
  listeners.forEach((l) => l());
}

export function mapBackendModeToLabel(mode?: string | null): ActiveResponderMode {
  if (mode === 'llm_with_validation') return 'LLM with state validation';
  if (mode === 'llm_no_validation') return 'LLM without validation';
  return 'Rule-based responder';
}

export function mapLabelToBackendMode(
  mode: ActiveResponderMode
): 'rule_based' | 'llm_no_validation' | 'llm_with_validation' {
  if (mode === 'LLM with state validation') return 'llm_with_validation';
  if (mode === 'LLM without validation') return 'llm_no_validation';
  return 'rule_based';
}

export function subscribeResponderMode(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getActiveResponderMode(): ActiveResponderMode {
  return activeMode;
}

export async function fetchResponderConfigFromServer(): Promise<ActiveResponderMode> {
  const { data } = await apiClient.get<{
    activeConfig: { mode: string } | null;
  }>('/ai/config');
  activeMode = mapBackendModeToLabel(data.activeConfig?.mode);
  notify();
  return activeMode;
}

export async function setActiveResponderMode(
  mode: ActiveResponderMode
): Promise<void> {
  const backendMode = mapLabelToBackendMode(mode);
  await apiClient.put('/ai/config', { mode: backendMode });
  activeMode = mode;
  notify();
}
