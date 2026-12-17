export type AuditCategory =
  | 'Authentication'
  | 'Decoys'
  | 'Configuration'
  | 'IOC Review';

export type AuditCategoryFilter = 'All' | AuditCategory;
export type AuditDateRange = 'All' | 'Today' | '7D' | '30D';
export type AuditOutcome = 'Success' | 'Failure';
export type AuditOutcomeFilter = 'All' | AuditOutcome;
export type AuditDateGroup = 'Today' | 'Yesterday' | 'Earlier';

export interface AuditConfigChange {
  key: string;
  previous: string;
  next: string;
}

export interface AuditLogRecord {
  id: string;
  category: AuditCategory;
  actionTitle: string;
  description: string;
  timestamp: string;
  dateGroup: AuditDateGroup;
  daysAgo: number;
  administrator: string;
  targetResource: string;
  outcome: AuditOutcome;
  configChange?: AuditConfigChange;
}
