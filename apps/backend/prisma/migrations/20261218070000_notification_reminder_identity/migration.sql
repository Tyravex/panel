ALTER TABLE "Notification"
  ADD COLUMN "incidentId" TEXT,
  ADD COLUMN "sourceRevision" INTEGER,
  ADD COLUMN "deliveryRevision" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "reminderCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "supersededById" INTEGER;

ALTER TABLE "Notification"
  ADD CONSTRAINT "Notification_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "SystemAlertIncident"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "Notification_supersededById_fkey" FOREIGN KEY ("supersededById") REFERENCES "Notification"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "Notification_delivery_revision_check" CHECK ("deliveryRevision" > 0 AND "reminderCount" >= 0 AND ("sourceRevision" IS NULL OR "sourceRevision" > 0)),
  ADD CONSTRAINT "Notification_supersession_check" CHECK ("supersededById" IS NULL OR "supersededById" <> "id");

-- Historical messages may contain arbitrary text. Parse only the known structured envelope,
-- and leave invalid/ambiguous messages untouched rather than aborting or inferring ownership.
CREATE FUNCTION pg_temp.notification_system_payload(value TEXT) RETURNS JSONB LANGUAGE plpgsql AS $$
BEGIN
  IF left(value, 18) <> 'tyravex:system:v1:' THEN RETURN NULL; END IF;
  RETURN substring(value FROM 19)::jsonb;
EXCEPTION WHEN OTHERS THEN RETURN NULL;
END $$;

UPDATE "Notification" n SET
  "incidentId" = i."id",
  "sourceRevision" = (p.data->>'revision')::integer
FROM "SystemAlertIncident" i, "Notification" original
CROSS JOIN LATERAL (SELECT pg_temp.notification_system_payload(original."content") AS data) p
WHERE n."id" = original."id"
  AND n."audience" = 'ADMIN'
  AND p.data->>'incidentId' = i."id"
  AND p.data->>'event' = i."event"
  AND p.data->>'resourceId' = i."resourceId"
  AND p.data->>'revision' ~ '^[1-9][0-9]{0,8}$'
  AND n."createdAt" >= i."openedAt";

-- Preserve every row and its read flag. Only the active inbox collapses old hourly reminders;
-- full history still exposes the originals and their explicit supersession relationship.
WITH ranked AS (
  SELECT n."id", first_value(n."id") OVER (
    PARTITION BY n."userId", n."incidentId" ORDER BY n."read" ASC, n."id" DESC
  ) AS canonical
  FROM "Notification" n JOIN "SystemAlertIncident" i ON i."id" = n."incidentId"
  WHERE i."active" AND n."resolvedAt" IS NULL AND n."severity" <> 'success'
)
UPDATE "Notification" n SET "supersededById" = ranked.canonical
FROM ranked WHERE n."id" = ranked."id" AND ranked."id" <> ranked.canonical;

WITH revisions AS (
 SELECT "userId", "incidentId", max("sourceRevision") AS revision, count(*)::integer - 1 AS reminders,
        max("lastOccurredAt") AS observed
 FROM "Notification" WHERE "incidentId" IS NOT NULL AND "severity" <> 'success' AND "resolvedAt" IS NULL
 GROUP BY "userId", "incidentId"
)
UPDATE "Notification" n SET "sourceRevision" = r.revision, "reminderCount" = r.reminders,
  "lastOccurredAt" = greatest(n."lastOccurredAt", r.observed),
  "dedupeKey" = 'system:' || n."incidentId" || ':active'
FROM revisions r JOIN "SystemAlertIncident" i ON i."id" = r."incidentId"
WHERE n."userId" = r."userId" AND n."incidentId" = r."incidentId"
 AND i."active" AND n."supersededById" IS NULL AND n."resolvedAt" IS NULL AND n."severity" <> 'success';

CREATE INDEX "Notification_incidentId_userId_idx" ON "Notification"("incidentId", "userId");
CREATE INDEX "Notification_userId_supersededById_audience_read_idx" ON "Notification"("userId", "supersededById", "audience", "read");
CREATE UNIQUE INDEX "Notification_active_incident_recipient_key"
 ON "Notification"("userId", "incidentId")
 WHERE "incidentId" IS NOT NULL AND "supersededById" IS NULL AND "resolvedAt" IS NULL AND "severity" <> 'success';
