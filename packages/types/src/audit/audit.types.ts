export const AUDIT_PAGE_SIZES = [20, 50, 100] as const;
export const AUDIT_EXPORT_LIMIT = 10000;
export const AUDIT_RETENTION_DAYS = [30, 90, 180, 365] as const;
export type AuditModule =
  | "accounts"
  | "roles"
  | "services"
  | "infrastructure"
  | "eggs"
  | "plugins"
  | "appearance"
  | "system";
export type AuditTone = "create" | "update" | "warning" | "delete" | "settings";
export interface AuditEntry {
  id: string;
  actorId: number | null;
  actor: { id: number; username: string; avatar?: string | null } | null;
  actorSnapshot: { id?: number; username?: string } | null;
  targetSnapshot: { name?: string } | null;
  action: string;
  targetType: string;
  targetId: string;
  metadata: unknown;
  createdAt: string;
}
export interface AuditFilters {
  page?: string;
  limit?: string;
  action?: string;
  actorId?: string;
  actorQuery?: string;
  module?: string;
  targetType?: string;
  targetId?: string;
  from?: string;
  to?: string;
}
export interface AuditResponse {
  items: AuditEntry[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}
export interface AuditRetentionSettings {
  retentionDays: number | null;
  updatedAt: string | null;
}
