-- Extend the existing JSON configuration registry without rewriting stored settings.
ALTER TABLE "SystemConfiguration" DROP CONSTRAINT "SystemConfiguration_section_check";
ALTER TABLE "SystemConfiguration" ADD CONSTRAINT "SystemConfiguration_section_check"
CHECK ("section" IN ('maintenance','security','mail','backups','alerts','operations','resources'));

-- Bound the lookup cost for terminal operation history cleanup.
CREATE INDEX "SystemTask_status_finishedAt_id_idx" ON "SystemTask" ("status", "finishedAt", "id");
