import { useCallback, useEffect, useMemo, useState } from 'react';
import apiClient from '@/services/api/client';
import { getApiErrorMessage } from '@/services/api/api-error';
import { useSocketSync } from '@/services/socket/SocketProvider';
import type {
  AuditCategory,
  AuditCategoryFilter,
  AuditDateGroup,
  AuditDateRange,
  AuditLogRecord,
  AuditOutcomeFilter,
} from '../types/audit.types';

const PAGE_SIZE = 10;
const DATE_GROUP_ORDER: AuditDateGroup[] = ['Today', 'Yesterday', 'Earlier'];

interface BackendAuditLog {
  auditId: string;
  category: 'authentication' | 'decoys' | 'configuration' | 'ioc_review' | 'system';
  action: string;
  description: string;
  outcome: 'success' | 'failure' | 'blocked';
  actorEmail?: string | null;
  targetId?: string | null;
  targetType?: string | null;
  changes?: Record<string, unknown> | null;
  createdAt: string;
}

export interface AuditLogSection {
  title: AuditDateGroup;
  data: AuditLogRecord[];
}

function mapCategory(cat: BackendAuditLog['category']): AuditCategory {
  if (cat === 'authentication') return 'Authentication';
  if (cat === 'decoys') return 'Decoys';
  if (cat === 'ioc_review') return 'IOC Review';
  return 'Configuration';
}

function computeDateMeta(iso: string): { dateGroup: AuditDateGroup; daysAgo: number } {
  const date = new Date(iso);
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startYesterday = startToday - 24 * 60 * 60 * 1000;
  const ts = date.getTime();
  const daysAgo = Math.max(0, Math.floor((Date.now() - ts) / (24 * 60 * 60 * 1000)));
  if (ts >= startToday) return { dateGroup: 'Today', daysAgo: 0 };
  if (ts >= startYesterday) return { dateGroup: 'Yesterday', daysAgo: 1 };
  return { dateGroup: 'Earlier', daysAgo };
}

function mapAuditRecord(raw: BackendAuditLog): AuditLogRecord {
  const { dateGroup, daysAgo } = computeDateMeta(raw.createdAt);
  const d = new Date(raw.createdAt);
  return {
    id: raw.auditId,
    category: mapCategory(raw.category),
    actionTitle: raw.action,
    description: raw.description,
    timestamp: Number.isNaN(d.getTime()) ? raw.createdAt : d.toLocaleString(),
    dateGroup,
    daysAgo,
    administrator: raw.actorEmail || 'System',
    targetResource: raw.targetId || raw.targetType || 'System',
    outcome: raw.outcome === 'success' ? 'Success' : 'Failure',
    configChange:
      raw.changes && typeof raw.changes === 'object'
        ? {
            key: Object.keys(raw.changes)[0] || 'details',
            previous: '—',
            next: JSON.stringify(raw.changes),
          }
        : undefined,
  };
}

export function useAuditLogs() {
  const [records, setRecords] = useState<AuditLogRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] =
    useState<AuditCategoryFilter>('All');
  const [dateRange, setDateRange] = useState<AuditDateRange>('All');
  const [outcomeFilter, setOutcomeFilter] = useState<AuditOutcomeFilter>('All');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRecords = useCallback(async (isRefresh = false) => {
    try {
      setError(null);
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      const { data } = await apiClient.get<{ logs: BackendAuditLog[] }>('/audit-logs', {
        params: { limit: 100 },
      });
      setRecords(data.logs.map(mapAuditRecord));
      setVisibleCount(PAGE_SIZE);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadRecords(false);
  }, [loadRecords]);

  useSocketSync(
    ['audit:created'],
    () => {
      void loadRecords(true);
    },
    () => {
      void loadRecords(true);
    }
  );

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return records.filter((item) => {
      if (categoryFilter !== 'All' && item.category !== categoryFilter) {
        return false;
      }
      if (outcomeFilter !== 'All' && item.outcome !== outcomeFilter) {
        return false;
      }
      if (dateRange === 'Today' && item.daysAgo > 0) return false;
      if (dateRange === '7D' && item.daysAgo > 7) return false;
      if (dateRange === '30D' && item.daysAgo > 30) return false;

      if (q) {
        const matchesAction = item.actionTitle.toLowerCase().includes(q);
        const matchesId = item.id.toLowerCase().includes(q);
        const matchesResource = item.targetResource.toLowerCase().includes(q);
        if (!matchesAction && !matchesId && !matchesResource) {
          return false;
        }
      }

      return true;
    });
  }, [categoryFilter, dateRange, outcomeFilter, records, searchQuery]);

  const paginatedRecords = useMemo(
    () => filteredRecords.slice(0, visibleCount),
    [filteredRecords, visibleCount]
  );

  const hasMore = paginatedRecords.length < filteredRecords.length;

  const sections: AuditLogSection[] = useMemo(() => {
    return DATE_GROUP_ORDER.map((group) => ({
      title: group,
      data: paginatedRecords.filter((item) => item.dateGroup === group),
    })).filter((section) => section.data.length > 0);
  }, [paginatedRecords]);

  const loadMore = useCallback(() => {
    setVisibleCount((prev) => prev + PAGE_SIZE);
  }, []);

  const toggleExpanded = useCallback((id: string) => {
    setExpandedId((prev) => (prev === id ? null : id));
  }, []);

  const refresh = useCallback(() => {
    void loadRecords(true);
  }, [loadRecords]);

  return {
    sections,
    totalFiltered: filteredRecords.length,
    hasMore,
    searchQuery,
    categoryFilter,
    dateRange,
    outcomeFilter,
    expandedId,
    loading,
    refreshing,
    error,
    setSearchQuery,
    setCategoryFilter,
    setDateRange,
    setOutcomeFilter,
    loadMore,
    toggleExpanded,
    refresh,
  };
}
