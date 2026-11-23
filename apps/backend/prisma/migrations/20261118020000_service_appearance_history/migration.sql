ALTER TABLE "User" ADD COLUMN "serviceAppearance" JSONB;
CREATE INDEX "ServiceScheduleRun_serviceId_createdAt_id_idx" ON "ServiceScheduleRun"("serviceId", "createdAt", "id");
CREATE INDEX "ServiceScheduleRun_jobId_idx" ON "ServiceScheduleRun"("jobId");
