-- Reset receipts use a separate state machine and are never claimed by normal workers.
ALTER TABLE "SystemTask" DROP CONSTRAINT "SystemTask_kind_check";
ALTER TABLE "SystemTask" DROP CONSTRAINT "SystemTask_status_check";
ALTER TABLE "SystemTask" ADD CONSTRAINT "SystemTask_kind_check"
  CHECK ("kind" IN ('PANEL_BACKUP','BACKUP_VERIFY','ACCOUNT_RECOVERY','EMAIL_VERIFY','MAIL_TEST','SYSTEM_ALERT','PANEL_RESET'));
ALTER TABLE "SystemTask" ADD CONSTRAINT "SystemTask_status_check"
  CHECK ("status" IN ('PENDING','RUNNING','SUCCEEDED','FAILED','RESET_READY','RESET_RUNNING','RESET_DB_DONE','RESET_DONE','RESET_FAILED'));
ALTER TABLE "SystemTask" ADD CONSTRAINT "SystemTask_kind_status_check"
  CHECK (("kind"='PANEL_RESET' AND "status" IN ('RESET_READY','RESET_RUNNING','RESET_DB_DONE','RESET_DONE','RESET_FAILED'))
      OR ("kind"<>'PANEL_RESET' AND "status" IN ('PENDING','RUNNING','SUCCEEDED','FAILED')));
CREATE UNIQUE INDEX "SystemTask_single_reset_active_idx" ON "SystemTask" ("kind")
  WHERE "kind"='PANEL_RESET' AND "status" IN ('RESET_RUNNING','RESET_DB_DONE');
