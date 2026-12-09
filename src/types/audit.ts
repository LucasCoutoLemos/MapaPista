export type AuditAction = 'create' | 'update' | 'delete' | 'restore' | 'sync';

export type AuditCategory =
  | 'meta'
  | 'tank'
  | 'pump'
  | 'nozzle'
  | 'island'
  | 'reference'
  | 'fuel';

export type AuditChangeType = 'added' | 'updated' | 'removed';

export interface AuditDiffItem {
  category: AuditCategory;
  changeType: AuditChangeType;
  entityLabel: string;
  detail: string;
  before: string;
  after: string;
}

export interface AuditLogRecord {
  schemaVersion: 1;
  id: string;
  stationId: string;
  stationName: string;
  action: AuditAction;
  summary: string;
  changesCount: number;
  changes: AuditDiffItem[];
  actorUid: string;
  actorName: string;
  actorEmail: string;
  createdAt: string;
  timestampMs: number;
  snapshotJson: string;
}
