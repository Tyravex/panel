-- Bounded retention scans; these indexes do not enable deletion or rewrite any history.
CREATE INDEX "Notification_read_lastOccurredAt_id_idx" ON "Notification"("read","lastOccurredAt","id");
CREATE INDEX "SystemAlertIncident_active_recoveredAt_id_idx" ON "SystemAlertIncident"("active","recoveredAt","id");
CREATE INDEX "NotificationDelivery_status_updatedAt_id_idx" ON "NotificationDelivery"("status","updatedAt","id");
