ALTER TABLE "Notification"
  ADD COLUMN "audience" VARCHAR(16) NOT NULL DEFAULT 'PERSONAL',
  ADD COLUMN "category" VARCHAR(24) NOT NULL DEFAULT 'GENERAL',
  ADD COLUMN "severity" VARCHAR(16) NOT NULL DEFAULT 'info',
  ADD COLUMN "resourceType" VARCHAR(100),
  ADD COLUMN "resourceId" VARCHAR(100),
  ADD COLUMN "resourceName" VARCHAR(200),
  ADD COLUMN "eventKey" VARCHAR(100),
  ADD COLUMN "occurrences" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "lastOccurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "resolvedAt" TIMESTAMP(3),
  ADD COLUMN "relatedNotificationId" INTEGER,
  ADD COLUMN "dedupeKey" VARCHAR(200),
  ADD CONSTRAINT "Notification_audience_check" CHECK ("audience" IN ('PERSONAL','ADMIN')),
  ADD CONSTRAINT "Notification_category_check" CHECK ("category" IN ('ACCOUNT','SERVICE','INFRASTRUCTURE','BACKUP','UPDATE','SECURITY','PLUGIN','GENERAL')),
  ADD CONSTRAINT "Notification_severity_check" CHECK ("severity" IN ('info','success','warning','error')),
  ADD CONSTRAINT "Notification_occurrences_check" CHECK ("occurrences" > 0);
UPDATE "Notification" SET "lastOccurredAt" = "createdAt";

-- Classification uses trusted event families, never the recipient's current role.
DO $$
DECLARE notification RECORD; data JSONB; family TEXT; event TEXT; resource TEXT; outcome TEXT;
BEGIN
  FOR notification IN SELECT "id", "content" FROM "Notification" WHERE "content" ~ '^tyravex:(system|schedule|runtime|support|update|security|account):v1:' LOOP
    BEGIN
      data := substring(notification."content" FROM '^tyravex:[a-z]+:v1:(.*)$')::JSONB;
      IF jsonb_typeof(data) <> 'object' THEN CONTINUE; END IF;
    EXCEPTION WHEN invalid_text_representation THEN CONTINUE;
    END;
    family := split_part(notification."content", ':', 2);
    event := coalesce(data->>'event', data->>'kind', data->>'status');
    resource := coalesce(data->>'resourceId', data->>'serviceId');
    outcome := coalesce(data->>'status', data->>'kind');
    UPDATE "Notification" SET
      "audience" = CASE WHEN family IN ('system','update') THEN 'ADMIN' ELSE 'PERSONAL' END,
      "category" = CASE
        WHEN family = 'system' AND event IN ('nodeOffline','certificateExpiring') THEN 'INFRASTRUCTURE'
        WHEN family = 'system' AND event IN ('backupFailed','backupStorageLow') THEN 'BACKUP'
        WHEN family = 'system' AND event = 'jobFailed' THEN 'SERVICE'
        WHEN family IN ('runtime','schedule') AND data->>'action' = 'BACKUP' THEN 'BACKUP'
        WHEN family IN ('runtime','schedule') THEN 'SERVICE'
        WHEN family = 'support' THEN 'PLUGIN' WHEN family = 'update' THEN 'UPDATE'
        WHEN family = 'security' THEN 'SECURITY' WHEN family = 'account' THEN 'ACCOUNT' ELSE 'GENERAL' END,
      "severity" = CASE
        WHEN family = 'system' AND data->>'severity' IN ('success','warning') THEN data->>'severity'
        WHEN family = 'system' AND event <> 'SYSTEM_ALERT_TEST' THEN 'error'
        WHEN outcome IN ('FAILED','CRASHED','OOM_KILLED','START_FAILED','RESTART_EXHAUSTED') THEN 'error'
        WHEN outcome IN ('SKIPPED','UNKNOWN','RESTART_BLOCKED') THEN 'warning'
        WHEN outcome = 'COMPLETED' THEN 'success' ELSE 'info' END,
      "resourceType" = CASE WHEN family = 'system' THEN CASE
        WHEN event IN ('nodeOffline','certificateExpiring') THEN 'NODE'
        WHEN event IN ('backupFailed','backupStorageLow') THEN 'PANEL_BACKUP'
        WHEN event = 'smtpFailed' THEN 'MAIL' WHEN event = 'jobFailed' THEN 'SERVICE' ELSE 'SYSTEM' END
        WHEN family IN ('runtime','schedule','support') THEN 'SERVICE'
        WHEN family IN ('security','account') THEN 'ACCOUNT' ELSE 'SYSTEM' END,
      "resourceId" = CASE WHEN resource ~ '^[A-Za-z0-9_.:-]{1,100}$' THEN resource ELSE NULL END,
      "resourceName" = CASE WHEN length(coalesce(data->>'resourceName',data->>'serviceName')) BETWEEN 1 AND 200 THEN coalesce(data->>'resourceName',data->>'serviceName') ELSE NULL END,
      "eventKey" = CASE WHEN event ~ '^[A-Za-z0-9_.:-]{1,100}$' THEN event ELSE NULL END
    WHERE "id" = notification."id";
  END LOOP;
END $$;

UPDATE "Notification" SET "category" = CASE WHEN "content" LIKE 'Service schedule BACKUP:%' THEN 'BACKUP' ELSE 'SERVICE' END,
  "resourceType"='SERVICE',
  "resourceId"=substring("content" FROM '\(([A-Za-z0-9_-]{1,64})\)\.$'),
  "severity"=CASE WHEN "content" LIKE '%: COMPLETED (%' THEN 'success' WHEN "content" LIKE '%: FAILED (%' THEN 'error' ELSE 'warning' END
  WHERE "content" ~ '^Service schedule (RESTART|STOP|BACKUP): (COMPLETED|FAILED|SKIPPED|UNKNOWN) \([A-Za-z0-9_-]{1,64}\)\.$';

UPDATE "Notification" SET "category"='SERVICE', "resourceType"='SERVICE',
  "resourceId"=substring("content" FROM '^Installation requested for service ([A-Za-z0-9_-]{1,64})\. Waiting for execution\.$')
  WHERE "content" ~ '^Installation requested for service [A-Za-z0-9_-]{1,64}\. Waiting for execution\.$';

CREATE INDEX "Notification_userId_audience_id_idx" ON "Notification"("userId","audience","id");
CREATE INDEX "Notification_userId_dedupeKey_lastOccurredAt_idx" ON "Notification"("userId","dedupeKey","lastOccurredAt");
CREATE TABLE "NotificationPreference" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
  "scopeKey" VARCHAR(110) NOT NULL,
  "serviceId" TEXT REFERENCES "Service"("id") ON DELETE CASCADE,
  "value" JSONB NOT NULL,
  "inherit" BOOLEAN NOT NULL DEFAULT FALSE,
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version">0),
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "NotificationPreference_scope_check" CHECK (("scopeKey"='account' AND "serviceId" IS NULL AND NOT "inherit") OR ("scopeKey"='service:' || "serviceId" AND "serviceId" IS NOT NULL)),
  CONSTRAINT "NotificationPreference_value_check" CHECK (
    jsonb_typeof("value")='object' AND "value" - ARRAY['showSuccess','categories','channels'] = '{}'::JSONB
    AND (NOT "value" ? 'showSuccess' OR jsonb_typeof("value"->'showSuccess')='boolean')
    AND (NOT "value" ? 'categories' OR (jsonb_typeof("value"->'categories')='object' AND ("value"->'categories') - ARRAY['ACCOUNT','SERVICE','INFRASTRUCTURE','BACKUP','UPDATE','SECURITY','PLUGIN','GENERAL']='{}'::JSONB AND NOT jsonb_path_exists("value", '$.categories.* ? (@.type() != "boolean")')))
    AND (NOT "value" ? 'channels' OR (jsonb_typeof("value"->'channels')='object' AND ("value"->'channels') - ARRAY['panel','toast','email','discord','sound']='{}'::JSONB AND NOT jsonb_path_exists("value", '$.channels.* ? (@.type() != "boolean")')))
  )
);
CREATE UNIQUE INDEX "NotificationPreference_userId_scopeKey_key" ON "NotificationPreference"("userId","scopeKey");
