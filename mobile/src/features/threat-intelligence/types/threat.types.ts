export type IOCType = 'IP' | 'Domain' | 'URL' | 'Hash';
export type IOCTypeFilter = 'All' | IOCType;

export type ReviewStatus = 'Pending' | 'Approved' | 'Rejected';
export type ReviewStatusFilter = 'All' | ReviewStatus;

export type RuleFormat = 'Snort' | 'YARA';

export interface ThreatIndicator {
  id: string;
  value: string;
  type: IOCType;
  reviewStatus: ReviewStatus;
  sourceService: string;
  observedAt: string;
  firstSeen: string;
  lastSeen: string;
  occurrenceCount: number;
  sessionId: string;
  eventId: string;
  capturedInteraction: string;
  analystNotes: string;
  ruleDraft?: {
    format: RuleFormat;
    content: string;
  };
}

export interface ReviewSummaryCounts {
  pending: number;
  approved: number;
  rejected: number;
}
