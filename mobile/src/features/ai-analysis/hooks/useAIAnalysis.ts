import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import apiClient from '@/services/api/client';
import { getApiErrorMessage } from '@/services/api/api-error';
import { useSocketSync } from '@/services/socket/SocketProvider';
import {
  fetchResponderConfigFromServer,
  getActiveResponderMode,
  mapBackendModeToLabel,
  setActiveResponderMode,
  subscribeResponderMode,
} from '../store/responder.store';
import type {
  ActiveResponderMode,
  AIAnalysisTab,
  AIPerformanceData,
  AITimeRange,
  BackendEvaluationConfigKey,
  EvaluationConfigId,
  EvaluationConfigResult,
  EvaluationExperiment,
  EvaluationMetricKey,
  EvaluationReproducibility,
} from '../types/ai-analysis.types';

interface BackendAIPerformance {
  range: AITimeRange;
  engineStatus: 'active' | 'degraded' | 'unconfigured';
  activeMode: string;
  totalResponses: number;
  medianLatencyMs: number;
  p95LatencyMs: number;
  timeoutRate: number;
  fallbackRate: number;
  validation: {
    applicable: boolean;
    checkedCount: number;
    passedCount: number;
    failedCount: number;
    passRate: number | null;
  };
  latencyTrend: Array<{
    timestamp: string;
    avgLatencyMs: number;
    maxLatencyMs: number;
    count: number;
  }>;
}

interface BackendEvaluationRun {
  runId: string;
  name: string;
  description?: string;
  datasetName: string;
  datasetVersion?: string;
  status: string;
  totalTestCases: number;
  createdAt: string;
  reproducibility?: EvaluationReproducibility;
  results: Array<{
    configuration: BackendEvaluationConfigKey;
    sampleCount: number;
    metrics: {
      replyRealismScore: number | null;
      contradictionsPerSession: number;
      medianLatencyMs: number;
      p95LatencyMs: number;
      timeoutRate: number;
      fallbackRate: number;
      validationPassRate: number | null;
    };
  }>;
}

function mapConfigMeta(
  cfg: BackendEvaluationRun['results'][number]['configuration']
): Pick<EvaluationConfigResult, 'id' | 'name' | 'shortName' | 'color'> {
  if (cfg === 'llm_with_validation') {
    return {
      id: 'llm-validated',
      name: 'LLM + Validation',
      shortName: 'LLM+Val',
      color: '#D71920',
    };
  }
  if (cfg === 'llm_no_validation') {
    return {
      id: 'llm-unvalidated',
      name: 'LLM (Unvalidated)',
      shortName: 'LLM',
      color: '#D97706',
    };
  }
  if (cfg === 'cowrie_baseline') {
    return {
      id: 'cowrie',
      name: 'Cowrie Baseline',
      shortName: 'Cowrie',
      color: '#6B7280',
    };
  }
  return {
    id: 'rule-based' as EvaluationConfigId,
    name: 'Rule-based',
    shortName: 'Rule',
    color: '#2563EB',
  };
}

export function useAIAnalysis() {
  const [tab, setTab] = useState<AIAnalysisTab>('performance');
  const [timeRange, setTimeRange] = useState<AITimeRange>('24H');
  const [responderMode, setResponderModeState] = useState<ActiveResponderMode>(
    () => getActiveResponderMode()
  );
  const [performance, setPerformance] = useState<AIPerformanceData | null>(null);
  const [experiments, setExperiments] = useState<EvaluationExperiment[]>([]);
  const [selectedExperimentId, setSelectedExperimentId] = useState('');
  const [selectedMetric, setSelectedMetric] =
    useState<EvaluationMetricKey>('replyRealism');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return subscribeResponderMode(() => {
      setResponderModeState(getActiveResponderMode());
    });
  }, []);

  const setResponderMode = useCallback((mode: ActiveResponderMode) => {
    void setActiveResponderMode(mode).catch((err) => {
      setError(getApiErrorMessage(err));
    });
  }, []);

  const loadData = useCallback(
    async (isRefresh = false) => {
      try {
        setError(null);
        if (isRefresh) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }

        const [perfRes, evalRes] = await Promise.all([
          apiClient.get<BackendAIPerformance>('/ai/performance', {
            params: { range: timeRange },
          }),
          apiClient.get<{ runs: BackendEvaluationRun[] }>('/evaluations'),
          fetchResponderConfigFromServer().catch(() => null),
        ]);

        const perf = perfRes.data;
        const mappedPerf: AIPerformanceData = {
          engineStatus:
            perf.engineStatus === 'active'
              ? 'Ready'
              : perf.engineStatus === 'degraded'
                ? 'Degraded'
                : 'Offline',
          responderMode: mapBackendModeToLabel(perf.activeMode),
          validationEnabled: perf.validation.applicable,
          totalResponses: perf.totalResponses,
          medianLatencyMs: perf.medianLatencyMs,
          p95LatencyMs: perf.p95LatencyMs,
          timeoutRate: perf.timeoutRate,
          validationPassRate: perf.validation.passRate,
          fallbackRate: perf.fallbackRate,
          latencySeries: perf.latencyTrend.map((pt, idx) => {
            const d = new Date(pt.timestamp);
            const label = Number.isNaN(d.getTime())
              ? pt.timestamp
              : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            return {
              index: idx,
              label,
              timestamp: label,
              medianMs: pt.avgLatencyMs,
              p95Ms: pt.maxLatencyMs,
            };
          }),
        };
        setPerformance(mappedPerf);

        const mappedRuns: EvaluationExperiment[] = evalRes.data.runs.map((run) => ({
          id: run.runId,
          title: run.name,
          date: new Date(run.createdAt).toLocaleDateString(),
          status: run.status,
          sampleSize: `${run.totalTestCases} test cases`,
          datasetSummary: `${run.datasetName}${run.datasetVersion ? ` v${run.datasetVersion}` : ''}${run.description ? ` — ${run.description}` : ''}`,
          reproducibility: run.reproducibility,
          configs: run.results.map((r) => ({
            ...mapConfigMeta(r.configuration),
            backendConfiguration: r.configuration,
            replyRealismScore: r.metrics.replyRealismScore,
            contradictionsPerSession: r.metrics.contradictionsPerSession,
            medianLatencyMs: r.metrics.medianLatencyMs,
            p95LatencyMs: r.metrics.p95LatencyMs,
            timeoutRate: r.metrics.timeoutRate,
            fallbackRate: r.metrics.fallbackRate,
          })),
        }));
        setExperiments(mappedRuns);
        if (mappedRuns.length > 0 && !selectedExperimentId) {
          setSelectedExperimentId(mappedRuns[0].id);
        }
      } catch (err) {
        setError(getApiErrorMessage(err));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [selectedExperimentId, timeRange]
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const scheduleRefresh = useCallback(() => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      void loadData(true);
    }, 500);
  }, [loadData]);

  useSocketSync(
    ['event:ingested', 'evaluation:updated', 'responder:updated'],
    scheduleRefresh,
    () => void loadData(true)
  );

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, []);

  const selectedExperiment = useMemo(
    () =>
      experiments.find((exp) => exp.id === selectedExperimentId) ??
      experiments[0] ??
      null,
    [experiments, selectedExperimentId]
  );

  const refresh = useCallback(() => {
    void loadData(true);
  }, [loadData]);

  const exportEvaluationResults = useCallback(
    async (runId: string, format: 'json' | 'csv'): Promise<string> => {
      const response = await apiClient.get<string>(`/evaluations/${encodeURIComponent(runId)}/export`, {
        params: { format },
        responseType: format === 'csv' ? 'text' : 'json',
      });
      return typeof response.data === 'string'
        ? response.data
        : JSON.stringify(response.data, null, 2);
    },
    []
  );

  const submitRealismReview = useCallback(
    async (
      runId: string,
      configuration: BackendEvaluationConfigKey,
      score: number,
      rubricNotes?: string
    ) => {
      await apiClient.patch(`/evaluations/${encodeURIComponent(runId)}/realism`, {
        configuration,
        score,
        rubricNotes,
      });
      await loadData(true);
    },
    [loadData]
  );

  return {
    tab,
    timeRange,
    responderMode,
    performance,
    experiments,
    selectedExperiment,
    selectedExperimentId,
    selectedMetric,
    loading,
    refreshing,
    error,
    setTab,
    setTimeRange,
    setResponderMode,
    setSelectedExperimentId,
    setSelectedMetric,
    refresh,
    exportEvaluationResults,
    submitRealismReview,
  };
}
