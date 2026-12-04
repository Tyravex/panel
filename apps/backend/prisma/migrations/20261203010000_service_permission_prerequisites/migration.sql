-- Add only explicit read prerequisites for existing action grants.
-- Never expand service:view into any module permission. Never remove existing grants.
BEGIN;
LOCK TABLE "ServiceMember", "ServiceInvitation" IN SHARE ROW EXCLUSIVE MODE;

WITH RECURSIVE dependencies(parent, child) AS (VALUES
  ('service:domains:manage', 'service:domains:view'),
  ('service:settings:update', 'service:settings:view'),
  ('service:appearance:manage', 'service:appearance:view'),
  ('service:members:manage', 'service:members:view'),
  ('service:minecraft:manage', 'service:minecraft:worlds:view'),
  ('service:minecraft:manage', 'service:minecraft:configuration:view'),
  ('service:minecraft:manage', 'service:minecraft:diagnostics:view'),
  ('service:minecraft:moderate', 'service:minecraft:players:view'),
  ('service:minecraft:op', 'service:minecraft:players:view'),
  ('service:minecraft:teleport', 'service:minecraft:players:view'),
  ('service:minecraft:gameplay', 'service:minecraft:players:view'),
  ('service:minecraft:give', 'service:minecraft:players:view'),
  ('service:minecraft:worlds:delete', 'service:minecraft:worlds:view'),
  ('service:minecraft:extensions', 'service:minecraft:extensions:view'),
  ('service:console:send', 'service:console:view'),
  ('service:files:write', 'service:files:read'),
  ('service:backups:create', 'service:backups:view'),
  ('service:backups:download', 'service:backups:view'),
  ('service:backups:restore', 'service:backups:view'),
  ('service:backups:delete', 'service:backups:view'),
  ('service:environment:manage', 'service:environment:view'),
  ('service:software:manage', 'service:software:view'),
  ('service:databases:manage', 'service:databases:view'),
  ('service:databases:credentials', 'service:databases:view'),
  ('service:operations:manage', 'service:operations:view'),
  ('service:schedules:manage', 'service:schedules:view'),
  ('service:sftp:read', 'service:sftp:connect'),
  ('service:sftp:write', 'service:sftp:connect'),
  ('service:sftp:write', 'service:sftp:read')
), expanded(id, permission) AS (
  SELECT "id", unnest("permissions") FROM "ServiceMember"
  UNION
  SELECT e.id, d.child FROM expanded e JOIN dependencies d ON d.parent = e.permission
), additions AS (
  SELECT original."id", ARRAY(SELECT DISTINCT e.permission FROM expanded e WHERE e.id = original."id" AND NOT e.permission = ANY(original."permissions") ORDER BY e.permission) AS extra
  FROM "ServiceMember" original
)
UPDATE "ServiceMember" target SET "permissions" = target."permissions" || additions.extra, "updatedAt" = CURRENT_TIMESTAMP
FROM additions WHERE target."id" = additions."id" AND cardinality(additions.extra) > 0;

WITH RECURSIVE dependencies(parent, child) AS (VALUES
  ('service:domains:manage', 'service:domains:view'),
  ('service:settings:update', 'service:settings:view'),
  ('service:appearance:manage', 'service:appearance:view'),
  ('service:members:manage', 'service:members:view'),
  ('service:minecraft:manage', 'service:minecraft:worlds:view'),
  ('service:minecraft:manage', 'service:minecraft:configuration:view'),
  ('service:minecraft:manage', 'service:minecraft:diagnostics:view'),
  ('service:minecraft:moderate', 'service:minecraft:players:view'),
  ('service:minecraft:op', 'service:minecraft:players:view'),
  ('service:minecraft:teleport', 'service:minecraft:players:view'),
  ('service:minecraft:gameplay', 'service:minecraft:players:view'),
  ('service:minecraft:give', 'service:minecraft:players:view'),
  ('service:minecraft:worlds:delete', 'service:minecraft:worlds:view'),
  ('service:minecraft:extensions', 'service:minecraft:extensions:view'),
  ('service:console:send', 'service:console:view'),
  ('service:files:write', 'service:files:read'),
  ('service:backups:create', 'service:backups:view'),
  ('service:backups:download', 'service:backups:view'),
  ('service:backups:restore', 'service:backups:view'),
  ('service:backups:delete', 'service:backups:view'),
  ('service:environment:manage', 'service:environment:view'),
  ('service:software:manage', 'service:software:view'),
  ('service:databases:manage', 'service:databases:view'),
  ('service:databases:credentials', 'service:databases:view'),
  ('service:operations:manage', 'service:operations:view'),
  ('service:schedules:manage', 'service:schedules:view'),
  ('service:sftp:read', 'service:sftp:connect'),
  ('service:sftp:write', 'service:sftp:connect'),
  ('service:sftp:write', 'service:sftp:read')
), expanded(id, permission) AS (
  SELECT "id", unnest("permissions") FROM "ServiceInvitation" WHERE "acceptedAt" IS NULL
  UNION
  SELECT e.id, d.child FROM expanded e JOIN dependencies d ON d.parent = e.permission
), additions AS (
  SELECT original."id", ARRAY(SELECT DISTINCT e.permission FROM expanded e WHERE e.id = original."id" AND NOT e.permission = ANY(original."permissions") ORDER BY e.permission) AS extra
  FROM "ServiceInvitation" original WHERE original."acceptedAt" IS NULL
)
UPDATE "ServiceInvitation" target SET "permissions" = target."permissions" || additions.extra
FROM additions WHERE target."id" = additions."id" AND cardinality(additions.extra) > 0;

COMMIT;
