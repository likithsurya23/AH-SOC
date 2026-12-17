export type AIAnalysisTab = 'performance' | 'evaluation';
export type AITimeRange = '1H' | '24H' | '7D';
export type AIEngineStatus = 'Ready' | 'Degraded' | 'Offline';

export type ActiveResponderMode =
  | 'Rule-based responder'
  | 'LLM without validation'
  | 'LLM with state validation';

export type LatencyPoint = {
  index: number;
  label: string;
  timestamp: string;
  medianMs: number;
  p95Ms: number;
};

export interface AIPerformanceData {
  engineStatus: AIEngineStatus;
  responderMode: ActiveResponderMode;
  validationEnabled: boolean;
  totalResponses: number;
  medianLatencyMs: number;
  p95LatencyMs: number;
  timeoutRate: number;
  validationPassRate: number | null;
  fallbackRate: number | null;
  latencySeries: LatencyPoint[];
}

export type EvaluationConfigId =
  | 'rule-based'
  | 'llm-unvalidated'
  | 'llm-validated'
  | 'cowrie';

export type BackendEvaluationConfigKey =
  | 'rule_based'
  | 'llm_no_validation'
  | 'llm_with_validation'
  | 'cowrie_baseline';

export type EvaluationMetricKey =
  | 'replyRealism'
  | 'contradictions'
  | 'medianLatency'
  | 'p95Latency'
  | 'timeouts'
  | 'fallbacks';

export interface EvaluationConfigResult {
  id: EvaluationConfigId;
  backendConfiguration?: BackendEvaluationConfigKey;
  name: string;
  shortName: string;
  replyRealismScore: number | null;
  contradictionsPerSession: number;
  medianLatencyMs: number;
  p95LatencyMs: number;
  timeoutRate: number;
  fallbackRate: number | null;
  color: string;
}

export interface EvaluationReproducibility {
  modelId?: string | null;
  modelRevision?: string | null;
  quantization?: string | null;
  temperature?: number | null;
  maxNewTokens?: number | null;
  timeoutSeconds?: number | null;
  cowrieVersion?: string | null;
}

export interface EvaluationExperiment {
  id: string;
  title: string;
  date: string;
  status?: string;
  sampleSize: string;
  datasetSummary: string;
  reproducibility?: EvaluationReproducibility;
  configs: EvaluationConfigResult[];
}
