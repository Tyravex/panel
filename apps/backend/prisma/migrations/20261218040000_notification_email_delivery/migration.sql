-- Notification e-mail is durable control-plane work, dispatched outside HTTP transactions.
-- Preserve reset/update task kinds and their separate lifecycle status constraint.
ALTER TABLE "SystemTask" DROP CONSTRAINT "SystemTask_kind_check";
ALTER TABLE "SystemTask" ADD CONSTRAINT "SystemTask_kind_check"
  CHECK ("kind" IN ('PANEL_BACKUP','BACKUP_VERIFY','ACCOUNT_RECOVERY','EMAIL_VERIFY','MAIL_TEST','SYSTEM_ALERT','PANEL_RESET','PANEL_UPDATE','NOTIFICATION_EMAIL'));
