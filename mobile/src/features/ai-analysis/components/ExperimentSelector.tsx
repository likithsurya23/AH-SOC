import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { EmptyState } from '@/components/feedback/EmptyState';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';
import type { EvaluationExperiment } from '../types/ai-analysis.types';

interface ExperimentSelectorProps {
  experiments: EvaluationExperiment[];
  selectedId: string;
  selectedExperiment: EvaluationExperiment | null;
  onSelect: (id: string) => void;
  onExport?: (format: 'csv' | 'json') => void;
  exporting?: boolean;
}

export function ExperimentSelector({
  experiments,
  selectedId,
  selectedExperiment,
  onSelect,
  onExport,
  exporting = false,
}: ExperimentSelectorProps) {
  if (experiments.length === 0) {
    return (
      <EmptyState
        icon="flask-outline"
        title="No evaluation runs recorded"
        description="Run the Python evaluation pipeline (evaluation/runner.py) to compare rule-based, LLM, and Cowrie baseline configurations."
      />
    );
  }

  const repro = selectedExperiment?.reproducibility;

  return (
    <View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        className="mb-3"
        contentContainerStyle={{ gap: 8 }}
      >
        {experiments.map((exp) => {
          const selected = exp.id === selectedId;
          return (
            <TouchableOpacity
              key={exp.id}
              onPress={() => {
                console.log('[AIAnalysis] Experiment selected:', exp.id);
                onSelect(exp.id);
              }}
              className="rounded-full border px-3.5 py-1.5"
              style={{
                borderColor: selected
                  ? colors.brand.primary
                  : colors.border.light,
                backgroundColor: selected
                  ? colors.brand.primary
                  : colors.background.surface,
              }}
              accessibilityRole="button"
            >
              <Text
                className="text-xs font-bold"
                style={{
                  color: selected
                    ? colors.text.inverse
                    : colors.text.secondary,
                }}
              >
                {exp.id}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {selectedExperiment ? (
        <Card
          className="p-4"
          style={{
            borderColor: colors.border.light,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.04,
            shadowRadius: 8,
            elevation: 2,
          }}
        >
          <View className="flex-row items-center justify-between">
            <Text
              className="flex-1 pr-2 text-sm font-bold"
              style={{ color: colors.text.primary }}
            >
              {selectedExperiment.title}
            </Text>
            <Badge
              label={
                selectedExperiment.status
                  ? selectedExperiment.status.toUpperCase()
                  : 'Controlled Benchmark'
              }
              variant={selectedExperiment.status === 'failed' ? 'critical' : 'info'}
            />
          </View>

          <Text
            className="mt-1.5 text-xs"
            style={{ color: colors.text.muted }}
          >
            {selectedExperiment.datasetSummary}
          </Text>

          {repro &&
          (repro.modelId || repro.cowrieVersion || repro.quantization) ? (
            <View
              className="mt-3 rounded-lg p-2.5"
              style={{ backgroundColor: colors.background.primary }}
            >
              <Text
                className="text-[10px] font-bold uppercase tracking-wider"
                style={{ color: colors.text.muted }}
              >
                Pinned Reproducibility
              </Text>
              {repro.modelId ? (
                <Text
                  className="mt-1 text-[11px]"
                  style={{ color: colors.text.secondary }}
                >
                  Model: {repro.modelId}
                  {repro.modelRevision ? ` (${repro.modelRevision})` : ''}
                  {repro.quantization ? ` · ${repro.quantization}` : ''}
                </Text>
              ) : null}
              {repro.cowrieVersion ? (
                <Text
                  className="mt-0.5 text-[11px]"
                  style={{ color: colors.text.secondary }}
                >
                  Cowrie Baseline: {repro.cowrieVersion}
                </Text>
              ) : null}
            </View>
          ) : null}

          <View
            className="mt-3 flex-row items-center justify-between border-t pt-2.5"
            style={{ borderTopColor: colors.border.light }}
          >
            <Text
              className="text-[11px] font-medium"
              style={{ color: colors.text.secondary }}
            >
              {selectedExperiment.sampleSize} · {selectedExperiment.date}
            </Text>

            {onExport ? (
              <View className="flex-row gap-2">
                <TouchableOpacity
                  onPress={() => onExport('csv')}
                  disabled={exporting}
                  className="flex-row items-center rounded-lg border px-2.5 py-1"
                  style={{
                    borderColor: colors.border.light,
                    backgroundColor: colors.background.primary,
                    opacity: exporting ? 0.6 : 1,
                  }}
                  accessibilityRole="button"
                >
                  <Ionicons
                    name="download-outline"
                    size={12}
                    color={colors.text.primary}
                  />
                  <Text
                    className="ml-1 text-[11px] font-semibold"
                    style={{ color: colors.text.primary }}
                  >
                    CSV
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => onExport('json')}
                  disabled={exporting}
                  className="flex-row items-center rounded-lg border px-2.5 py-1"
                  style={{
                    borderColor: colors.border.light,
                    backgroundColor: colors.background.primary,
                    opacity: exporting ? 0.6 : 1,
                  }}
                  accessibilityRole="button"
                >
                  <Ionicons
                    name="code-download-outline"
                    size={12}
                    color={colors.text.primary}
                  />
                  <Text
                    className="ml-1 text-[11px] font-semibold"
                    style={{ color: colors.text.primary }}
                  >
                    JSON
                  </Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        </Card>
      ) : null}
    </View>
  );
}
