-- CreateTable
CREATE TABLE "ServiceSchedule" (
    "id" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "action" TEXT NOT NULL,
    "cadence" TEXT NOT NULL,
    "timezone" TEXT NOT NULL,
    "at" TIMESTAMP(3),
    "time" TEXT,
    "days" INTEGER[],
    "stopForBackup" BOOLEAN NOT NULL DEFAULT false,
    "resumeAfterBackup" BOOLEAN NOT NULL DEFAULT false,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "deletedAt" TIMESTAMP(3),
    "nextRunAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ServiceSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ServiceScheduleRun" (
    "id" TEXT NOT NULL,
    "scheduleId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "ownerId" INTEGER NOT NULL,
    "nodeId" TEXT,
    "occurrence" TEXT NOT NULL,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "action" TEXT NOT NULL,
    "stopForBackup" BOOLEAN NOT NULL,
    "resumeAfterBackup" BOOLEAN NOT NULL,
    "status" TEXT NOT NULL,
    "phase" TEXT NOT NULL DEFAULT 'CLAIMED',
    "workerId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "wasRunning" BOOLEAN NOT NULL DEFAULT false,
    "jobId" TEXT,
    "backupId" TEXT,
    "errorCode" TEXT,
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ServiceScheduleRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ServiceSchedule_enabled_nextRunAt_idx" ON "ServiceSchedule"("enabled", "nextRunAt");

-- CreateIndex
CREATE INDEX "ServiceSchedule_serviceId_idx" ON "ServiceSchedule"("serviceId");

-- CreateIndex
CREATE INDEX "ServiceScheduleRun_serviceId_status_idx" ON "ServiceScheduleRun"("serviceId", "status");

-- CreateIndex
CREATE INDEX "ServiceScheduleRun_status_expiresAt_idx" ON "ServiceScheduleRun"("status", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "ServiceScheduleRun_scheduleId_occurrence_key" ON "ServiceScheduleRun"("scheduleId", "occurrence");

-- AddForeignKey
ALTER TABLE "ServiceSchedule" ADD CONSTRAINT "ServiceSchedule_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceSchedule" ADD CONSTRAINT "ServiceSchedule_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceScheduleRun" ADD CONSTRAINT "ServiceScheduleRun_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "ServiceSchedule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceScheduleRun" ADD CONSTRAINT "ServiceScheduleRun_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ServiceScheduleRun" ADD CONSTRAINT "ServiceScheduleRun_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


ALTER TABLE "ServiceSchedule" ADD CONSTRAINT "ServiceSchedule_action_check" CHECK ("action" IN ('RESTART','STOP','BACKUP'));
ALTER TABLE "ServiceSchedule" ADD CONSTRAINT "ServiceSchedule_cadence_check" CHECK ("cadence" IN ('ONCE','DAILY','WEEKLY'));
ALTER TABLE "ServiceScheduleRun" ADD CONSTRAINT "ServiceScheduleRun_status_check" CHECK ("status" IN ('RUNNING','COMPLETED','FAILED','SKIPPED','UNKNOWN'));
CREATE UNIQUE INDEX "ServiceScheduleRun_one_active_service" ON "ServiceScheduleRun"("serviceId") WHERE "status" = 'RUNNING';

ALTER TABLE "ServiceScheduleRun" ADD CONSTRAINT "ServiceScheduleRun_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "Job"("id") ON DELETE SET NULL ON UPDATE CASCADE;
