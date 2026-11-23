ALTER TABLE "User" ADD COLUMN "sessionIdleMinutes" INTEGER;
ALTER TABLE "Session" ADD COLUMN "lastActivityAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "User" ADD CONSTRAINT "User_sessionIdleMinutes_check" CHECK ("sessionIdleMinutes" IS NULL OR "sessionIdleMinutes" IN (15,30,60,240));
