-- Cover per-user chronological snapshots and cursor-based history separately.
CREATE INDEX "Notification_userId_createdAt_id_idx" ON "Notification" ("userId", "createdAt", "id");
CREATE INDEX "Notification_userId_id_idx" ON "Notification" ("userId", "id");
