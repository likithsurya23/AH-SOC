import React from 'react';
import { Platform, Text, View } from 'react-native';
import type { SSHInteraction } from '../types/session.types';

const MONO_FONT = Platform.OS === 'ios' ? 'Menlo' : 'monospace';

interface TerminalViewerProps {
  interactions: SSHInteraction[];
  highlightedIndex?: number;
}

export function TerminalViewer({
  interactions,
  highlightedIndex,
}: TerminalViewerProps) {
  return (
    <View
      className="overflow-hidden rounded-2xl border"
      style={{
        backgroundColor: '#0F172A',
        borderColor: '#1E293B',
      }}
    >
      {/* Terminal Top Bar (Read-only indicator) */}
      <View
        className="flex-row items-center justify-between border-b px-4 py-2.5"
        style={{
          backgroundColor: '#1E293B',
          borderBottomColor: '#334155',
        }}
      >
        <View className="flex-row items-center gap-1.5">
          <View className="h-2.5 w-2.5 rounded-full bg-red-500" />
          <View className="h-2.5 w-2.5 rounded-full bg-amber-400" />
          <View className="h-2.5 w-2.5 rounded-full bg-green-500" />
        </View>
        <Text
          className="text-[11px] font-semibold"
          style={{ color: '#94A3B8', fontFamily: MONO_FONT }}
        >
          READ-ONLY SSH TRANSCRIPT
        </Text>
      </View>

      <View className="p-4">
        {interactions.map((item, idx) => {
          const isHighlighted = highlightedIndex === idx;
          return (
            <View
              key={item.id}
              className={`rounded-xl p-2.5 ${
                idx < interactions.length - 1 ? 'mb-3' : ''
              }`}
              style={
                isHighlighted
                  ? {
                      backgroundColor: 'rgba(215, 25, 32, 0.14)',
                      borderWidth: 1,
                      borderColor: 'rgba(215, 25, 32, 0.45)',
                    }
                  : undefined
              }
            >
              <View className="mb-1 flex-row flex-wrap items-center justify-between gap-1">
                <Text
                  className="text-[10px]"
                  style={{ color: '#64748B', fontFamily: MONO_FONT }}
                >
                  [{item.timestamp}]
                </Text>

                <View className="flex-row items-center gap-1.5">
                  {item.responderMode ? (
                    <View
                      className="rounded px-1.5 py-0.5"
                      style={{ backgroundColor: '#1E293B' }}
                    >
                      <Text
                        className="text-[10px]"
                        style={{ color: '#CBD5E1', fontFamily: MONO_FONT }}
                      >
                        {item.responderMode}
                      </Text>
                    </View>
                  ) : null}

                  {item.validationOutcome &&
                  item.validationOutcome !== 'N/A' ? (
                    <View
                      className="rounded px-1.5 py-0.5"
                      style={{
                        backgroundColor:
                          item.validationOutcome === 'Passed'
                            ? 'rgba(22, 163, 74, 0.2)'
                            : 'rgba(217, 119, 6, 0.2)',
                      }}
                    >
                      <Text
                        className="text-[10px] font-semibold"
                        style={{
                          color:
                            item.validationOutcome === 'Passed'
                              ? '#4ADE80'
                              : '#FBBF24',
                          fontFamily: MONO_FONT,
                        }}
                      >
                        {item.validationOutcome}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>

              <Text
                selectable
                className="text-xs font-bold"
                style={{ color: '#F87171', fontFamily: MONO_FONT }}
              >
                $ {item.command}
              </Text>

              <Text
                selectable
                className="mt-1 text-xs leading-5"
                style={{ color: '#E2E8F0', fontFamily: MONO_FONT }}
              >
                {item.response}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}
