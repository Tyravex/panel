CREATE TABLE "SystemTask" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "kind" VARCHAR(30) NOT NULL CHECK ("kind" IN ('PANEL_BACKUP','BACKUP_VERIFY','ACCOUNT_RECOVERY','EMAIL_VERIFY','MAIL_TEST','SYSTEM_ALERT')),
  "status" VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK ("status" IN ('PENDING','RUNNING','SUCCEEDED','FAILED')),
  "dedupeKey" TEXT UNIQUE,
  "payload" JSONB,
  "encryptedPayload" TEXT,
  "result" JSONB,
  "errorCode" VARCHAR(100),
  "actorId" INTEGER,
  "actorName" VARCHAR(100),
  "workerId" TEXT,
  "leaseUntil" TIMESTAMP(3),
  "scheduledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "startedAt" TIMESTAMP(3),
  "finishedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "SystemTask_status_scheduledAt_idx" ON "SystemTask" ("status", "scheduledAt");
CREATE INDEX "SystemTask_kind_createdAt_idx" ON "SystemTask" ("kind", "createdAt");
