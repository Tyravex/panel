CREATE TABLE "SystemAlertIncident" (
  "id" TEXT NOT NULL,
  "sourceKey" VARCHAR(240) NOT NULL,
  "event" VARCHAR(40) NOT NULL,
  "resourceId" VARCHAR(100) NOT NULL,
  "resourceName" VARCHAR(200) NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "occurrenceCount" INTEGER NOT NULL DEFAULT 1,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastObservedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastNotifiedAt" TIMESTAMP(3),
  "recoveredAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SystemAlertIncident_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SystemAlertIncident_event_check" CHECK ("event" IN ('nodeOffline','diskLow','certificateExpiring','backupStorageLow')),
  CONSTRAINT "SystemAlertIncident_count_check" CHECK ("occurrenceCount" >= 1 AND "revision" >= 1),
  CONSTRAINT "SystemAlertIncident_state_check" CHECK (("active" AND "recoveredAt" IS NULL) OR (NOT "active" AND "recoveredAt" IS NOT NULL))
);
CREATE UNIQUE INDEX "SystemAlertIncident_sourceKey_key" ON "SystemAlertIncident"("sourceKey");
CREATE INDEX "SystemAlertIncident_active_event_idx" ON "SystemAlertIncident"("active","event");
