CREATE TABLE "ServiceTransfer" (
  "id" TEXT PRIMARY KEY,
  "serviceId" TEXT NOT NULL REFERENCES "Service"("id") ON DELETE RESTRICT,
  "actorId" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT,
  "sourceNodeId" TEXT NOT NULL REFERENCES "Node"("id") ON DELETE RESTRICT,
  "targetNodeId" TEXT NOT NULL REFERENCES "Node"("id") ON DELETE RESTRICT,
  "status" TEXT NOT NULL DEFAULT 'PREPARED', "phase" TEXT NOT NULL DEFAULT 'PREFLIGHT',
  "expectedRevision" TIMESTAMP(3) NOT NULL, "plan" JSONB NOT NULL,
  "stateEncrypted" TEXT, "copyBackups" BOOLEAN NOT NULL DEFAULT false,
  "copiedBytes" BIGINT NOT NULL DEFAULT 0, "totalBytes" BIGINT,
  "cancelRequested" BOOLEAN NOT NULL DEFAULT false, "cutoverAt" TIMESTAMP(3),
  "errorCode" TEXT, "workerId" TEXT, "heartbeatAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL, "expiresAt" TIMESTAMP(3) NOT NULL,
  "finishedAt" TIMESTAMP(3),
  CONSTRAINT "ServiceTransfer_nodes_check" CHECK ("sourceNodeId" <> "targetNodeId"),
  CONSTRAINT "ServiceTransfer_status_check" CHECK ("status" IN ('PREPARED','QUEUED','RUNNING','UNKNOWN','COMPLETED','FAILED','CANCELLED')),
  CONSTRAINT "ServiceTransfer_phase_check" CHECK ("phase" IN ('PREFLIGHT','RESERVING','STOPPING','EXPORTING','COPYING','VERIFYING','PREPARING','CUTOVER','ACTIVATING','COMPLETED','CANCELLING','CANCELLED','RECOVERY_REQUIRED')),
  CONSTRAINT "ServiceTransfer_bytes_check" CHECK ("copiedBytes" >= 0 AND ("totalBytes" IS NULL OR "totalBytes" >= "copiedBytes"))
);
CREATE INDEX "ServiceTransfer_serviceId_createdAt_idx" ON "ServiceTransfer"("serviceId", "createdAt");
CREATE INDEX "ServiceTransfer_status_heartbeatAt_idx" ON "ServiceTransfer"("status", "heartbeatAt");
-- Uncertain outcomes keep their reservation; they must never silently start a second migration.
CREATE UNIQUE INDEX "ServiceTransfer_one_active_idx" ON "ServiceTransfer"("serviceId") WHERE "status" IN ('QUEUED','RUNNING','UNKNOWN');
CREATE TABLE "ServiceTransferCommand" (
  "id" TEXT PRIMARY KEY, "transferId" TEXT NOT NULL REFERENCES "ServiceTransfer"("id") ON DELETE CASCADE,
  "step" TEXT NOT NULL, "nodeId" TEXT NOT NULL, "sessionId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'SENT', "requestEncrypted" TEXT NOT NULL,
  "resultEncrypted" TEXT, "resultHash" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL, "finishedAt" TIMESTAMP(3),
  CONSTRAINT "ServiceTransferCommand_status_check" CHECK ("status" IN ('SENT','EXECUTING','COMPLETED','FAILED','UNKNOWN'))
);
CREATE UNIQUE INDEX "ServiceTransferCommand_transferId_step_key" ON "ServiceTransferCommand"("transferId","step");
CREATE INDEX "ServiceTransferCommand_status_expiresAt_idx" ON "ServiceTransferCommand"("status","expiresAt");
INSERT INTO "Permission" ("id","name") VALUES ('service-migrate-any','service:migrate:any') ON CONFLICT ("name") DO NOTHING;
INSERT INTO "_PermissionToRole" ("A","B") SELECT p."id",r."id" FROM "Role" r CROSS JOIN "Permission" p WHERE r."name"='Owner' AND p."name"='service:migrate:any' ON CONFLICT DO NOTHING;
