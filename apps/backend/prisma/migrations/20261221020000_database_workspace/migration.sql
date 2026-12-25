CREATE TABLE "ServiceDatabaseBackup" (
 "id" TEXT PRIMARY KEY, "databaseId" TEXT NOT NULL REFERENCES "ServiceDatabase"("id") ON DELETE RESTRICT,
 "engine" TEXT NOT NULL, "format" TEXT NOT NULL, "origin" TEXT NOT NULL,
 "bytes" BIGINT NOT NULL CHECK ("bytes">=0), "sha256" TEXT NOT NULL,
 "metadataEncrypted" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "ServiceDatabaseBackup_databaseId_createdAt_idx" ON "ServiceDatabaseBackup"("databaseId","createdAt");
CREATE TABLE "ServiceDatabaseOperation" (
 "id" TEXT PRIMARY KEY, "databaseId" TEXT NOT NULL REFERENCES "ServiceDatabase"("id") ON DELETE RESTRICT,
 "serviceId" TEXT NOT NULL REFERENCES "Service"("id") ON DELETE RESTRICT,
 "actorId" INTEGER NOT NULL, "administrative" BOOLEAN NOT NULL DEFAULT false, "ownerId" INTEGER NOT NULL,
 "kind" TEXT NOT NULL CHECK ("kind" IN ('BACKUP','EXPORT','RESTORE','IMPORT','CLONE')),
 "status" TEXT NOT NULL DEFAULT 'QUEUED' CHECK ("status" IN ('QUEUED','RUNNING','COMPLETED','FAILED','UNKNOWN','SKIPPED')),
 "phase" TEXT NOT NULL DEFAULT 'QUEUED', "input" JSONB NOT NULL, "bytes" BIGINT NOT NULL DEFAULT 0,
 "errorCode" TEXT, "heartbeatAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "finishedAt" TIMESTAMP(3)
);
CREATE UNIQUE INDEX "ServiceDatabaseOperation_one_active_idx" ON "ServiceDatabaseOperation"("databaseId") WHERE "status" IN ('QUEUED','RUNNING','UNKNOWN');
CREATE UNIQUE INDEX "ServiceDatabaseOperation_one_service_active_idx" ON "ServiceDatabaseOperation"("serviceId") WHERE "status" IN ('QUEUED','RUNNING','UNKNOWN');
CREATE INDEX "ServiceDatabaseOperation_status_createdAt_idx" ON "ServiceDatabaseOperation"("status","createdAt");
CREATE INDEX "ServiceDatabaseOperation_databaseId_createdAt_idx" ON "ServiceDatabaseOperation"("databaseId","createdAt");
CREATE TABLE "ServiceDatabaseBackupSchedule" (
 "databaseId" TEXT PRIMARY KEY REFERENCES "ServiceDatabase"("id") ON DELETE CASCADE,
 "actorId" INTEGER NOT NULL, "administrative" BOOLEAN NOT NULL DEFAULT false, "enabled" BOOLEAN NOT NULL DEFAULT false,
 "hour" INTEGER NOT NULL DEFAULT 2 CHECK ("hour" BETWEEN 0 AND 23),
 "minute" INTEGER NOT NULL DEFAULT 0 CHECK ("minute" BETWEEN 0 AND 59),
 "keep" INTEGER NOT NULL DEFAULT 7 CHECK ("keep" BETWEEN 1 AND 100),
 "maxBytes" BIGINT NOT NULL DEFAULT 1073741824 CHECK ("maxBytes" BETWEEN 1048576 AND 107374182400),
 "userId" TEXT NOT NULL, "nextAt" TIMESTAMP(3), "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "ServiceDatabaseBackupSchedule_enabled_nextAt_idx" ON "ServiceDatabaseBackupSchedule"("enabled","nextAt");
CREATE TABLE "ServiceDatabaseBackupPolicy" (
 "serviceId" TEXT PRIMARY KEY REFERENCES "Service"("id") ON DELETE CASCADE,
 "manualLimit" INTEGER NOT NULL DEFAULT 5 CHECK ("manualLimit" BETWEEN 1 AND 100),
 "automaticLimit" INTEGER NOT NULL DEFAULT 7 CHECK ("automaticLimit" BETWEEN 1 AND 100),
 "maxBytes" BIGINT NOT NULL DEFAULT 1073741824 CHECK ("maxBytes" BETWEEN 1048576 AND 107374182400)
);
-- Preserve the existing ability to delete managed databases, without granting new data access.
UPDATE "ServiceMember" SET "permissions"=array_append("permissions",'service:databases:delete') WHERE 'service:databases:manage'=ANY("permissions") AND NOT 'service:databases:delete'=ANY("permissions");
UPDATE "ServiceInvitation" SET "permissions"=array_append("permissions",'service:databases:delete') WHERE 'service:databases:manage'=ANY("permissions") AND NOT 'service:databases:delete'=ANY("permissions");
