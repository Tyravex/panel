CREATE TABLE "ServiceRuntimePolicy" (
 "serviceId" TEXT PRIMARY KEY REFERENCES "Service"("id") ON DELETE CASCADE,
 "enabled" BOOLEAN NOT NULL DEFAULT false,
 "desiredState" TEXT NOT NULL DEFAULT 'STOPPED' CHECK ("desiredState" IN ('RUNNING','STOPPED')),
 "maxAttempts" INTEGER NOT NULL DEFAULT 3 CHECK ("maxAttempts" BETWEEN 1 AND 10),
 "initialDelaySeconds" INTEGER NOT NULL DEFAULT 10 CHECK ("initialDelaySeconds" BETWEEN 5 AND 300),
 "maxDelaySeconds" INTEGER NOT NULL DEFAULT 300 CHECK ("maxDelaySeconds" BETWEEN "initialDelaySeconds" AND 3600),
 "resetAfterSeconds" INTEGER NOT NULL DEFAULT 600 CHECK ("resetAfterSeconds" BETWEEN 60 AND 86400),
 "version" INTEGER NOT NULL DEFAULT 1,
 "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE "ServiceRuntimeEvent" (
 "id" TEXT PRIMARY KEY,
 "serviceId" TEXT NOT NULL REFERENCES "Service"("id") ON DELETE CASCADE,
 "kind" TEXT NOT NULL CHECK ("kind" IN ('STARTED','STOPPED','CRASHED','OOM_KILLED','START_FAILED','RESTART_SCHEDULED','RESTART_EXHAUSTED','RESTART_BLOCKED')),
 "occurredAt" TIMESTAMP(3) NOT NULL,
 "exitCode" INTEGER,
 "oomKilled" BOOLEAN NOT NULL DEFAULT false,
 "manual" BOOLEAN NOT NULL DEFAULT false,
 "attempt" INTEGER NOT NULL DEFAULT 0 CHECK ("attempt" BETWEEN 0 AND 10),
 "code" TEXT,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "ServiceRuntimeEvent_serviceId_occurredAt_id_idx" ON "ServiceRuntimeEvent"("serviceId", "occurredAt" DESC, "id");
