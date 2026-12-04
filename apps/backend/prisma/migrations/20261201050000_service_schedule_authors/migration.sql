CREATE TABLE "ServiceScheduleAuthor" (
 "scheduleId" TEXT PRIMARY KEY REFERENCES "ServiceSchedule"("id") ON DELETE CASCADE,
 "actorId" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT
);
CREATE TABLE "ServiceScheduleRunAuthor" (
 "runId" TEXT PRIMARY KEY REFERENCES "ServiceScheduleRun"("id") ON DELETE CASCADE,
 "actorId" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT
);
