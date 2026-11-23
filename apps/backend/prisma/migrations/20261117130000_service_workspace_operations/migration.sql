CREATE TABLE "ServiceWorkspaceOperation" (
 "id" TEXT NOT NULL,
 "serviceId" TEXT NOT NULL,
 "actorId" INTEGER NOT NULL,
 "nodeId" TEXT NOT NULL,
 "sessionId" TEXT NOT NULL,
 "operation" TEXT NOT NULL,
 "status" TEXT NOT NULL DEFAULT 'PREPARED',
 "administrative" BOOLEAN NOT NULL DEFAULT false,
 "requestEncrypted" TEXT NOT NULL,
 "resultEncrypted" TEXT,
 "resultHash" TEXT,
 "expiresAt" TIMESTAMP(3) NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "finishedAt" TIMESTAMP(3),
 CONSTRAINT "ServiceWorkspaceOperation_pkey" PRIMARY KEY ("id"),
 CONSTRAINT "ServiceWorkspaceOperation_status_check" CHECK ("status" IN ('PREPARED','SENT','EXECUTING','COMPLETED','FAILED','UNKNOWN'))
);
CREATE INDEX "ServiceWorkspaceOperation_serviceId_status_idx" ON "ServiceWorkspaceOperation"("serviceId","status");
CREATE INDEX "ServiceWorkspaceOperation_expiresAt_idx" ON "ServiceWorkspaceOperation"("expiresAt");
ALTER TABLE "ServiceWorkspaceOperation" ADD CONSTRAINT "ServiceWorkspaceOperation_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ServiceWorkspaceOperation" ADD CONSTRAINT "ServiceWorkspaceOperation_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
