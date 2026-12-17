import React, { useState } from 'react';
import {
  Alert,
  Modal,
  RefreshControl,
  ScrollView,
  Share,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { ErrorState } from '@/components/feedback/ErrorState';
import { LoadingIndicator } from '@/components/feedback/LoadingIndicator';
import { colors } from '@/theme';
import { AIAnalysisHeader } from '../components/AIAnalysisHeader';
import { ConfigComparisonChart } from '../components/ConfigComparisonChart';
import { ConfigComparisonTable } from '../components/ConfigComparisonTable';
import { EngineStatusCard } from '../components/EngineStatusCard';
import { ExperimentSelector } from '../components/ExperimentSelector';
import { LatencyTrendChart } from '../components/LatencyTrendChart';
import { PerformanceKpiGrid } from '../components/PerformanceKpiGrid';
import { ValidationBreakdownCard } from '../components/ValidationBreakdownCard';
import { useAIAnalysis } from '../hooks/useAIAnalysis';
import type { EvaluationConfigResult } from '../types/ai-analysis.types';

export function AIAnalysisScreen() {
  const {
    tab,
    timeRange,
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
  } = useAIAnalysis();

  const [exporting, setExporting] = useState(false);
  const [reviewTarget, setReviewTarget] = useState<EvaluationConfigResult | null>(null);
  const [reviewScore, setReviewScore] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const handleExport = async (format: 'csv' | 'json') => {
    if (!selectedExperiment) return;
    try {
      setExporting(true);
      const content = await exportEvaluationResults(selectedExperiment.id, format);
      await Share.share({
        title: `${selectedExperiment.id}.${format}`,
        message: content,
      });
    } catch (err) {
      Alert.alert(
        'Export failed',
        err instanceof Error ? err.message : 'Unable to export evaluation results.'
      );
    } finally {
      setExporting(false);
    }
  };

  const openRealismModal = (cfg: EvaluationConfigResult) => {
    setReviewTarget(cfg);
    setReviewScore(cfg.replyRealismScore !== null ? String(cfg.replyRealismScore) : '');
    setReviewNotes('');
  };

  const handleSubmitReview = async () => {
    if (!selectedExperiment || !reviewTarget) return;
    const numericScore = Number(reviewScore);
    if (!Number.isFinite(numericScore) || numericScore < 0 || numericScore > 100) {
      Alert.alert('Invalid score', 'Enter a realism score between 0 and 100.');
      return;
    }
    try {
      setSubmittingReview(true);
      const backendKey =
        reviewTarget.backendConfiguration ??
        (reviewTarget.id === 'llm-validated'
          ? 'llm_with_validation'
          : reviewTarget.id === 'llm-unvalidated'
            ? 'llm_no_validation'
            : reviewTarget.id === 'cowrie'
              ? 'cowrie_baseline'
              : 'rule_based');
      await submitRealismReview(
        selectedExperiment.id,
        backendKey,
        numericScore,
        reviewNotes.trim() || undefined
      );
      setReviewTarget(null);
    } catch (err) {
      Alert.alert(
        'Review submission failed',
        err instanceof Error ? err.message : 'Unable to submit realism review.'
      );
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <View
      className="flex-1"
      style={{ backgroundColor: colors.background.primary }}
    >
      <StatusBar style="light" />
      <AIAnalysisHeader />

      {/* Top Tab Switcher */}
      <View className="px-5 pt-4">
        <View
          className="flex-row rounded-xl border p-1"
          style={{
            backgroundColor: colors.background.surface,
            borderColor: colors.border.light,
          }}
        >
          <TouchableOpacity
            onPress={() => {
              console.log('[AIAnalysis] Tab pressed: performance');
              setTab('performance');
            }}
            className="flex-1 items-center rounded-lg py-2"
            style={{
              backgroundColor:
                tab === 'performance' ? colors.brand.primary : 'transparent',
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === 'performance' }}
          >
            <Text
              className="text-xs font-bold"
              style={{
                color:
                  tab === 'performance'
                    ? colors.text.inverse
                    : colors.text.secondary,
              }}
            >
              Performance
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              console.log('[AIAnalysis] Tab pressed: evaluation');
              setTab('evaluation');
            }}
            className="flex-1 items-center rounded-lg py-2"
            style={{
              backgroundColor:
                tab === 'evaluation' ? colors.brand.primary : 'transparent',
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === 'evaluation' }}
          >
            <Text
              className="text-xs font-bold"
              style={{
                color:
                  tab === 'evaluation'
                    ? colors.text.inverse
                    : colors.text.secondary,
              }}
            >
              Evaluation
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {loading && !performance ? (
        <LoadingIndicator message="Loading AI responder analytics..." />
      ) : error ? (
        <View className="px-5 py-6">
          <ErrorState message={error} onRetry={refresh} />
        </View>
      ) : (
        <ScrollView
          className="flex-1"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 16 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refresh}
              tintColor={colors.brand.primary}
              colors={[colors.brand.primary]}
            />
          }
        >
          {tab === 'performance' && performance ? (
            <View>
              <EngineStatusCard
                status={performance.engineStatus}
                responderMode={performance.responderMode}
                onChangeMode={setResponderMode}
              />

              <PerformanceKpiGrid data={performance} />

              <LatencyTrendChart
                series={performance.latencySeries}
                timeRange={timeRange}
                onChangeTimeRange={setTimeRange}
                onRetry={refresh}
              />

              <ValidationBreakdownCard data={performance} />

              <Text
                className="mt-5 text-center text-[11px] font-medium"
                style={{ color: colors.text.muted }}
              >
                {performance.engineStatus === 'Offline'
                  ? 'RESPONDER TELEMETRY · OFFLINE OR UNCONFIGURED'
                  : 'LIVE RESPONDER TELEMETRY · SYNCED WITH BACKEND'}
              </Text>
            </View>
          ) : (
            <View>
              <ExperimentSelector
                experiments={experiments}
                selectedId={selectedExperimentId}
                selectedExperiment={selectedExperiment}
                onSelect={setSelectedExperimentId}
                onExport={handleExport}
                exporting={exporting}
              />

              {selectedExperiment ? (
                <>
                  <ConfigComparisonChart
                    configs={selectedExperiment.configs}
                    selectedMetric={selectedMetric}
                    onSelectMetric={setSelectedMetric}
                  />

                  <ConfigComparisonTable
                    configs={selectedExperiment.configs}
                    onRateRealism={openRealismModal}
                  />
                </>
              ) : null}

              <Text
                className="mt-3 text-center text-[11px] font-medium"
                style={{ color: colors.text.muted }}
              >
                CONTROLLED EVALUATION RESULTS · SEPARATE FROM LIVE METRICS
              </Text>
            </View>
          )}
        </ScrollView>
      )}

      <Modal
        visible={reviewTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setReviewTarget(null)}
      >
        <View
          className="flex-1 items-center justify-center px-5"
          style={{ backgroundColor: 'rgba(0, 0, 0, 0.45)' }}
        >
          <View
            className="w-full rounded-2xl border p-5"
            style={{
              backgroundColor: colors.background.surface,
              borderColor: colors.border.light,
            }}
          >
            <Text
              className="text-base font-bold"
              style={{ color: colors.text.primary }}
            >
              Human Realism Review
            </Text>
            <Text
              className="mt-1 text-xs"
              style={{ color: colors.text.muted }}
            >
              {reviewTarget?.name} · Score 0–100 based on terminal plausibility and consistency
            </Text>

            <Text
              className="mt-4 text-xs font-semibold"
              style={{ color: colors.text.secondary }}
            >
              Realism Score (0–100)
            </Text>
            <TextInput
              value={reviewScore}
              onChangeText={setReviewScore}
              keyboardType="numeric"
              placeholder="e.g. 85"
              placeholderTextColor={colors.text.muted}
              className="mt-1.5 rounded-xl border px-3.5 py-2.5 text-sm"
              style={{
                borderColor: colors.border.light,
                backgroundColor: colors.background.primary,
                color: colors.text.primary,
              }}
            />

            <Text
              className="mt-3 text-xs font-semibold"
              style={{ color: colors.text.secondary }}
            >
              Rubric Notes (optional)
            </Text>
            <TextInput
              value={reviewNotes}
              onChangeText={setReviewNotes}
              placeholder="Summarize statefulness, formatting, or error fidelity"
              placeholderTextColor={colors.text.muted}
              multiline
              numberOfLines={3}
              className="mt-1.5 rounded-xl border px-3.5 py-2.5 text-sm"
              style={{
                borderColor: colors.border.light,
                backgroundColor: colors.background.primary,
                color: colors.text.primary,
                textAlignVertical: 'top',
              }}
            />

            <View className="mt-5 flex-row justify-end gap-2.5">
              <TouchableOpacity
                onPress={() => setReviewTarget(null)}
                disabled={submittingReview}
                className="rounded-xl border px-4 py-2.5"
                style={{ borderColor: colors.border.light }}
              >
                <Text
                  className="text-xs font-bold"
                  style={{ color: colors.text.secondary }}
                >
                  Cancel
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleSubmitReview}
                disabled={submittingReview}
                className="rounded-xl px-4 py-2.5"
                style={{
                  backgroundColor: colors.brand.primary,
                  opacity: submittingReview ? 0.65 : 1,
                }}
              >
                <Text
                  className="text-xs font-bold"
                  style={{ color: colors.text.inverse }}
                >
                  {submittingReview ? 'Saving...' : 'Submit Review'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}
