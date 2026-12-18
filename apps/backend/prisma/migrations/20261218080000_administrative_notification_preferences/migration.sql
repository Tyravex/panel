-- A separate scope preserves every existing personal/service preference unchanged.
ALTER TABLE "NotificationPreference" DROP CONSTRAINT "NotificationPreference_scope_check";
ALTER TABLE "NotificationPreference" ADD CONSTRAINT "NotificationPreference_scope_check" CHECK (
  ("scopeKey" IN ('account','administrative') AND "serviceId" IS NULL AND NOT "inherit")
  OR ("scopeKey" = 'service:' || "serviceId" AND "serviceId" IS NOT NULL)
);
