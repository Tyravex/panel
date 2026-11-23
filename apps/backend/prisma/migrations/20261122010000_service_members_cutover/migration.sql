-- Preserve legacy records in an inert archive while removing them from the active ORM.
-- The entire cutover is atomic; uncertain legacy work requires operator reconciliation.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
LOCK TABLE "Server", "ServerMember", "Service", "ServiceMember", "Job", "Permission", "Role", "_PermissionToRole" IN ACCESS EXCLUSIVE MODE;

DO $$
BEGIN
  IF to_regnamespace('tyravex_legacy_hosting') IS NOT NULL THEN
    RAISE EXCEPTION 'Legacy hosting archive already exists; inspect migration history';
  END IF;
  IF EXISTS (SELECT 1 FROM "Job" WHERE "serverId" IS NOT NULL AND "status" IN ('PENDING', 'DISPATCHING', 'QUEUED', 'RUNNING')) THEN
    RAISE EXCEPTION 'Reconcile active legacy jobs before migrating hosting records';
  END IF;
  IF EXISTS (SELECT 1 FROM "Server" old JOIN "Service" current ON current."serverId" = old.id WHERE current."userId" IS DISTINCT FROM old."userId") THEN
    RAISE EXCEPTION 'Legacy server and linked service owners differ';
  END IF;
  IF EXISTS (SELECT 1 FROM "ServerMember", unnest(COALESCE(permissions, ARRAY[]::text[])) AS key WHERE key NOT IN (
    'server:view', 'server:console:view', 'server:console:send', 'server:power:start', 'server:power:stop', 'server:power:restart',
    'server:files:read', 'server:files:write', 'server:backups:create', 'server:settings:update',
    'service:view', 'service:console:view', 'service:console:send', 'service:power:start', 'service:power:stop', 'service:power:restart',
    'service:files:read', 'service:files:write', 'service:backups:create', 'service:settings:update'
  )) THEN
    RAISE EXCEPTION 'Unsupported legacy membership permission; review grants before cutover';
  END IF;
  IF EXISTS (SELECT 1 FROM "Server" old LEFT JOIN "Service" linked ON linked."serverId" = old.id JOIN "Service" collision ON collision.id = 'legacy-service-' || old.id::text WHERE linked.id IS NULL) THEN
    RAISE EXCEPTION 'Generated legacy service identifier is already in use';
  END IF;
END $$;

CREATE SCHEMA "tyravex_legacy_hosting";
CREATE TABLE "tyravex_legacy_hosting"."ServiceServerLink" (
  "serverId" INTEGER PRIMARY KEY,
  "serviceId" TEXT NOT NULL UNIQUE,
  "archivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO "tyravex_legacy_hosting"."ServiceServerLink" ("serverId", "serviceId")
SELECT old.id, COALESCE(current.id, 'legacy-service-' || old.id::text)
FROM "Server" old LEFT JOIN "Service" current ON current."serverId" = old.id;

INSERT INTO "ServiceCategory" (id, key, name, description, "createdAt", "updatedAt")
SELECT 'legacy-hosting-category', 'other', 'Other services', 'Additional hosted services and applications.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM "Server" old LEFT JOIN "Service" current ON current."serverId" = old.id WHERE current.id IS NULL)
ON CONFLICT (key) DO NOTHING;

-- A historical online flag is not proof of a provisioned Agent environment.
INSERT INTO "Service" (id, name, "userId", "categoryId", "installStatus", "createdAt", "updatedAt")
SELECT mapping."serviceId", old.name, old."userId", category.id, 'DRAFT', old."createdAt", CURRENT_TIMESTAMP
FROM "Server" old
JOIN "tyravex_legacy_hosting"."ServiceServerLink" mapping ON mapping."serverId" = old.id
JOIN "ServiceCategory" category ON category.key = 'other'
LEFT JOIN "Service" current ON current."serverId" = old.id
WHERE current.id IS NULL;

INSERT INTO "ServiceMember" (id, "serviceId", "userId", permissions, "createdAt", "updatedAt")
SELECT 'legacy-member-' || old.id, mapping."serviceId", old."userId",
  ARRAY(SELECT DISTINCT regexp_replace(key, '^server:', 'service:') FROM unnest(COALESCE(old.permissions, ARRAY[]::text[])) AS key ORDER BY 1),
  old."createdAt", old."updatedAt"
FROM "ServerMember" old
JOIN "tyravex_legacy_hosting"."ServiceServerLink" mapping ON mapping."serverId" = old."serverId"
JOIN "Service" current ON current.id = mapping."serviceId"
WHERE old."userId" IS DISTINCT FROM current."userId"
ON CONFLICT ("serviceId", "userId") DO UPDATE SET
  permissions = ARRAY(SELECT DISTINCT key FROM unnest(COALESCE("ServiceMember".permissions, ARRAY[]::text[]) || EXCLUDED.permissions) AS key ORDER BY 1),
  "createdAt" = LEAST("ServiceMember"."createdAt", EXCLUDED."createdAt"),
  "updatedAt" = GREATEST("ServiceMember"."updatedAt", EXCLUDED."updatedAt");

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "Job" job JOIN "tyravex_legacy_hosting"."ServiceServerLink" mapping ON mapping."serverId" = job."serverId" WHERE job."serviceId" IS NOT NULL AND job."serviceId" <> mapping."serviceId") THEN
    RAISE EXCEPTION 'A legacy job references a different canonical service';
  END IF;
END $$;
UPDATE "Job" job SET "serviceId" = mapping."serviceId"
FROM "tyravex_legacy_hosting"."ServiceServerLink" mapping WHERE job."serverId" = mapping."serverId";

-- Retired global privileges are archived, never widened into all-Service permissions.
CREATE TABLE "tyravex_legacy_hosting"."RetiredPermission" AS
SELECT id, name FROM "Permission" WHERE name IN ('server:create', 'server:manage:any', 'server:suspend', 'server:unsuspend');
CREATE TABLE "tyravex_legacy_hosting"."RolePermission" AS
SELECT relation."B" AS "roleId", role.name AS "roleName", relation."A" AS "permissionId"
FROM "_PermissionToRole" relation JOIN "tyravex_legacy_hosting"."RetiredPermission" retired ON retired.id = relation."A"
JOIN "Role" role ON role.id = relation."B";
DELETE FROM "_PermissionToRole" relation USING "tyravex_legacy_hosting"."RetiredPermission" retired WHERE relation."A" = retired.id;
DELETE FROM "Permission" current USING "tyravex_legacy_hosting"."RetiredPermission" retired WHERE current.id = retired.id;

-- Archive original membership grants, runtime counters and owners without activating them.
ALTER TABLE "ServerMember" SET SCHEMA "tyravex_legacy_hosting";
ALTER TABLE "Server" SET SCHEMA "tyravex_legacy_hosting";
ALTER TABLE "tyravex_legacy_hosting"."Server" DROP CONSTRAINT "Server_userId_fkey";
ALTER TABLE "tyravex_legacy_hosting"."ServerMember" DROP CONSTRAINT "ServerMember_userId_fkey";
ALTER TABLE "Service" DROP COLUMN "serverId";
ALTER TABLE "Job" DROP COLUMN "serverId";
COMMIT;
