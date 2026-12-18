ALTER TABLE "SystemAlertIncident"
  ADD COLUMN "acknowledgedById" INTEGER,
  ADD COLUMN "acknowledgedAt" TIMESTAMP(3),
  ADD COLUMN "acknowledgementNote" VARCHAR(500),
  ADD COLUMN "acknowledgementVersion" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "escalatedSeverity" VARCHAR(16),
  ADD CONSTRAINT "SystemAlertIncident_acknowledgedById_fkey" FOREIGN KEY ("acknowledgedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "SystemAlertIncident_ack_version_check" CHECK ("acknowledgementVersion" >= 0),
  ADD CONSTRAINT "SystemAlertIncident_escalated_severity_check" CHECK ("escalatedSeverity" IS NULL OR "escalatedSeverity" IN ('warning','error','critical'));

CREATE TABLE "SystemAlertEscalation" (
  "id" TEXT PRIMARY KEY,
  "incidentId" TEXT NOT NULL REFERENCES "SystemAlertIncident"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "stepId" VARCHAR(100) NOT NULL,
  "queuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "SystemAlertEscalation_incidentId_stepId_key" ON "SystemAlertEscalation"("incidentId", "stepId");
