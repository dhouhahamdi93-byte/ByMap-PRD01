export type Role = 'ADMIN' | 'MODERATOR' | 'USER';
export type ReportStatus = 'OPEN' | 'RESOLVED';
export type ReportReason = 'SPAM' | 'SCAM' | 'HATE_SPEECH' | 'OTHER';
export type Decision = 'DISMISS' | 'REMOVE_PUBLICATION' | 'WARN_AUTHOR' | 'SUSPEND_AUTHOR';

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface City {
  _id: string;
  name: string;
  code: string;
}

export interface ReportUser {
  _id: string;
  name: string;
  role: Role;
  isSuspended?: boolean;
}

export interface Publication {
  _id: string;
  title: string;
  description: string;
  status: 'PUBLISHED' | 'REMOVED';
  authorId: ReportUser | null;
  cityId: City | null;
  zoneId: { _id: string; name: string } | null;
  createdAt: string;
}

export interface Report {
  _id: string;
  publicationId: Publication | null;
  reporterId: ReportUser | null;
  cityId: City | null;
  reason: ReportReason;
  status: ReportStatus;
  decision: string | null;
  decisionReason: string | null;
  processedBy: ReportUser | null;
  processedAt: string | null;
  createdAt: string;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

export interface AuditEntry {
  _id: string;
  actorId: ReportUser | null;
  action: string;
  targetType: string;
  targetId: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  reason: string;
  createdAt: string;
}

export interface DailyStatistics {
  date: string;
  received: number;
  resolved: number;
}

export interface Statistics {
  daily: DailyStatistics[];
  byCity: { city: string; count: number }[];
  receivedByCity: { city: string; count: number }[];
  resolvedByCity: { city: string; count: number }[];
  averageProcessingTimeMs: number;
  averageProcessingTimeHours: number;
  resolvedCount: number;
}
