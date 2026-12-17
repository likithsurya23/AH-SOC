import React from 'react';
import { Platform, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { EmptyState } from '@/components/feedback/EmptyState';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { colors } from '@/theme';
import { useSessionReplay } from '../hooks/useSessionReplay';
import type {
  DatabaseInteraction,
  HTTPInteraction,
  SessionDetail,
  SSHInteraction,
} from '../types/session.types';
import { ReplayControls } from './ReplayControls';
import { TerminalViewer } from './TerminalViewer';

const MONO_FONT = Platform.OS === 'ios' ? 'Menlo' : 'monospace';

function getHttpStatusVariant(code: number): BadgeVariant {
  if (code >= 500) return 'critical';
  if (code >= 400) return 'warning';
  return 'success';
}

interface InteractionTimelineProps {
  session: SessionDetail;
  onJumpToLatest?: () => void;
}

export function InteractionTimeline({
  session,
  onJumpToLatest,
}: InteractionTimelineProps) {
  const isActive = session.status === 'Active';
  const isCompletedSSH =
    session.service === 'SSH' && session.status === 'Completed';

  const sshInteractions = session.interactions.filter(
    (item): item is SSHInteraction => item.kind === 'ssh'
  );
  const httpInteractions = session.interactions.filter(
    (item): item is HTTPInteraction => item.kind === 'http'
  );
  const dbInteractions = session.interactions.filter(
    (item): item is DatabaseInteraction => item.kind === 'database'
  );

  const replay = useSessionReplay(sshInteractions.length, isCompletedSSH);

  const displayedSsh = isCompletedSSH
    ? sshInteractions.slice(0, replay.currentStep + 1)
    : sshInteractions;

  return (
    <View className="mt-5">
      <View className="mb-3 flex-row items-center justify-between">
        <Text
          className="text-base font-bold"
          style={{ color: colors.text.primary }}
        >
          Interaction Timeline
        </Text>

        {isActive && onJumpToLatest ? (
          <TouchableOpacity
            onPress={onJumpToLatest}
            className="flex-row items-center rounded-full px-3 py-1"
            style={{ backgroundColor: '#FEF2F2' }}
            accessibilityRole="button"
          >
            <Ionicons
              name="arrow-down-circle-outline"
              size={14}
              color={colors.brand.primary}
            />
            <Text
              className="ml-1 text-[11px] font-bold"
              style={{ color: colors.brand.primary }}
            >
              Jump to latest
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {session.interactions.length === 0 ? (
        <Card className="p-4" style={{ borderColor: colors.border.light }}>
          <EmptyState
            title="No interactions recorded"
            description="Timeline events will appear once interactions are captured."
          />
        </Card>
      ) : session.service === 'SSH' ? (
        <View>
          {isCompletedSSH ? (
            <ReplayControls
              isPlaying={replay.isPlaying}
              speed={replay.speed}
              currentStep={replay.currentStep}
              totalSteps={sshInteractions.length}
              onTogglePlay={replay.togglePlay}
              onChangeSpeed={replay.setSpeed}
              onSeek={replay.seek}
            />
          ) : null}

          <TerminalViewer
            interactions={displayedSsh}
            highlightedIndex={isCompletedSSH ? replay.currentStep : undefined}
          />
        </View>
      ) : session.service === 'HTTP' ? (
        <View>
          {httpInteractions.map((item) => (
            <Card
              key={item.id}
              className="mb-3 p-4"
              style={{ borderColor: colors.border.light }}
            >
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center">
                  <View
                    className="mr-2 rounded-md px-2 py-0.5"
                    style={{ backgroundColor: colors.background.primary }}
                  >
                    <Text
                      className="text-xs font-bold"
                      style={{ color: colors.text.primary }}
                    >
                      {item.method}
                    </Text>
                  </View>
                  <Text
                    className="text-xs font-semibold"
                    style={{ color: colors.text.primary, fontFamily: MONO_FONT }}
                  >
                    {item.path}
                  </Text>
                </View>

                <Badge
                  label={`${item.statusCode}`}
                  variant={getHttpStatusVariant(item.statusCode)}
                />
              </View>

              <Text
                className="mt-2 text-[11px]"
                style={{ color: colors.text.muted }}
              >
                {item.timestamp}
              </Text>
            </Card>
          ))}
        </View>
      ) : (
        <View>
          {dbInteractions.map((item) => (
            <Card
              key={item.id}
              className="mb-3 p-4"
              style={{ borderColor: colors.border.light }}
            >
              <Text
                className="text-[11px]"
                style={{ color: colors.text.muted }}
              >
                {item.timestamp}
              </Text>

              <View
                className="mt-2 rounded-xl p-3"
                style={{ backgroundColor: colors.background.primary }}
              >
                <Text
                  selectable
                  className="text-xs font-semibold"
                  style={{ color: colors.text.primary, fontFamily: MONO_FONT }}
                >
                  {item.query}
                </Text>
              </View>

              <Text
                className="mt-2.5 text-xs"
                style={{ color: colors.text.secondary }}
              >
                Response: {item.response}
              </Text>
            </Card>
          ))}
        </View>
      )}
    </View>
  );
}
