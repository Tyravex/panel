-- Diagnostic records remain visible in history but never inflate important alert counters.
ALTER TABLE "Notification" ADD COLUMN "isTest" BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE "Notification" ADD COLUMN "testChannel" VARCHAR(16);
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_test_channel_check" CHECK (
  ("isTest"=FALSE AND "testChannel" IS NULL) OR
  ("isTest"=TRUE AND "testChannel" IS NOT NULL AND "testChannel" IN ('panel','toast','sound','email','discord') AND "incidentId" IS NULL)
);
UPDATE "Notification" SET "isTest"=TRUE,"testChannel"='panel'
WHERE "eventKey"='SYSTEM_ALERT_TEST' AND "incidentId" IS NULL;
