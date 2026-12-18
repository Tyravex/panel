export const ALERT_DELIVERY_STATUSES = [
  "QUEUED",
  "RUNNING",
  "ACCEPTED",
  "FAILED",
  "SKIPPED",
  "SILENCED",
  "CANCELLED",
] as const;
export type AlertDeliveryStatus = (typeof ALERT_DELIVERY_STATUSES)[number];
export interface AlertDeliveryFilters {
  status?: string;
  from?: string;
  to?: string;
  cursor?: string;
  event?: string;
  severity?: string;
  userId?: string;
}
/** Provider acceptance is not evidence that the recipient read a message. */
export interface AlertDeliveryRecord {
  id: string;
  channel: "email" | "discord";
  deliveryRevision: number;
  status: AlertDeliveryStatus;
  attempts: number;
  lastErrorCode: string | null;
  createdAt: string;
  updatedAt: string;
  notification: {
    id: number;
    userId: number;
    severity: string;
    category: string;
    eventKey: string | null;
    resourceId: string | null;
    resourceName: string | null;
  };
  history: {
    attempt: number;
    status: AlertDeliveryStatus;
    errorCode: string | null;
    startedAt: string;
    finishedAt: string | null;
  }[];
}
export interface AlertDeliveryHistory {
  items: AlertDeliveryRecord[];
  nextCursor: string | null;
  limit: number;
}
