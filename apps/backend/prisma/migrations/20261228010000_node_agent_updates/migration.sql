CREATE TABLE "NodeAgentUpdateState" (
 "nodeId" TEXT PRIMARY KEY REFERENCES "Node"("id") ON DELETE CASCADE,
 "channel" TEXT NOT NULL DEFAULT 'stable' CHECK ("channel" IN ('stable','testing')),
 "automaticChecks" BOOLEAN NOT NULL DEFAULT true,
 "notifyUpdates" BOOLEAN NOT NULL DEFAULT true,
 "workerId" TEXT,
 "workerSeenAt" TIMESTAMP(3),
 "currentVersion" TEXT,
 "platform" TEXT,
 "notifiedVersion" TEXT,
 "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE TABLE "NodeAgentUpdateOperation" (
 "id" TEXT PRIMARY KEY,
 "nodeId" TEXT NOT NULL REFERENCES "Node"("id") ON DELETE RESTRICT,
 "version" TEXT NOT NULL,
 "previousVersion" TEXT NOT NULL,
 "platform" TEXT NOT NULL,
 "status" TEXT NOT NULL DEFAULT 'PENDING' CHECK ("status" IN ('PENDING','RUNNING','SUCCEEDED','FAILED','UNKNOWN','CANCELLED')),
 "phase" TEXT NOT NULL DEFAULT 'QUEUED' CHECK ("phase" IN ('QUEUED','DOWNLOADING','VERIFYING','INSTALLING','RESTARTING','HEALTH_CHECK','COMPLETED','ROLLING_BACK','ROLLED_BACK','FAILED')),
 "progress" INTEGER NOT NULL DEFAULT 0 CHECK ("progress" BETWEEN 0 AND 100),
 "workerId" TEXT NOT NULL,
 "errorCode" TEXT,
 "events" JSONB NOT NULL DEFAULT '[]',
 "actorId" INTEGER NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL,
 "finishedAt" TIMESTAMP(3)
);
CREATE INDEX "NodeAgentUpdateOperation_nodeId_createdAt_idx" ON "NodeAgentUpdateOperation"("nodeId","createdAt");
CREATE UNIQUE INDEX "NodeAgentUpdateOperation_active_node_key" ON "NodeAgentUpdateOperation"("nodeId") WHERE "status" IN ('PENDING','RUNNING','UNKNOWN');
