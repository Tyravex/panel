CREATE TABLE "ServiceSoftwareConfiguration" (
  "serviceId" TEXT PRIMARY KEY REFERENCES "Service"("id") ON DELETE CASCADE,
  "family" TEXT NOT NULL, "engine" TEXT NOT NULL,
  "gameVersion" TEXT, "engineVersion" TEXT, "javaMajor" INTEGER,
  "management" TEXT NOT NULL DEFAULT 'MANAGED', "runtime" JSONB NOT NULL,
  "detectedEngine" TEXT, "detectedVersion" TEXT, "detectedAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ServiceSoftwareConfiguration_management_check" CHECK ("management" IN ('MANAGED','CUSTOM')),
  CONSTRAINT "ServiceSoftwareConfiguration_java_check" CHECK ("javaMajor" IS NULL OR "javaMajor" IN (8,17,21,25))
);
CREATE TABLE "ServiceSoftwareOperation" (
  "id" TEXT PRIMARY KEY, "serviceId" TEXT NOT NULL REFERENCES "Service"("id") ON DELETE RESTRICT,
  "actorId" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT,
  "action" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'PREPARED',
  "phase" TEXT NOT NULL DEFAULT 'PREVIEW', "progress" INTEGER NOT NULL DEFAULT 0,
  "expectedRevision" TIMESTAMP(3) NOT NULL,
  "target" JSONB NOT NULL, "plan" JSONB NOT NULL, "before" JSONB NOT NULL,
  "workspaceRequestId" TEXT UNIQUE, "backupId" TEXT, "errorCode" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL, "finishedAt" TIMESTAMP(3),
  CONSTRAINT "ServiceSoftwareOperation_action_check" CHECK ("action" IN ('CHANGE','REINSTALL','RESET','RESTORE','ADOPT')),
  CONSTRAINT "ServiceSoftwareOperation_status_check" CHECK ("status" IN ('PREPARED','EXECUTING','COMPLETED','FAILED','UNKNOWN','CANCELLED')),
  CONSTRAINT "ServiceSoftwareOperation_progress_check" CHECK ("progress" BETWEEN 0 AND 100)
);
CREATE INDEX "ServiceSoftwareOperation_serviceId_createdAt_idx" ON "ServiceSoftwareOperation"("serviceId","createdAt");
CREATE INDEX "ServiceSoftwareOperation_status_expiresAt_idx" ON "ServiceSoftwareOperation"("status","expiresAt");

INSERT INTO "Permission" ("id","name") VALUES
 ('software-manage-any','service:software:manage:any'),
 ('software-reset-any','service:software:reset:any')
ON CONFLICT ("name") DO NOTHING;
INSERT INTO "_PermissionToRole" ("A","B")
SELECT p."id",r."id" FROM "Role" r CROSS JOIN "Permission" p
WHERE r."name"='Owner'
  AND p."name" IN ('service:software:manage:any','service:software:reset:any')
ON CONFLICT DO NOTHING;
