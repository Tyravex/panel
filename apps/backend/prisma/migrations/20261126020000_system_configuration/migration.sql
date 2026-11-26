CREATE TABLE "SystemConfiguration" (
  "section" VARCHAR(30) NOT NULL PRIMARY KEY,
  "value" JSONB NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" >= 1),
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SystemConfiguration_section_check" CHECK ("section" IN ('maintenance','security','mail','backups','alerts')),
  CONSTRAINT "SystemConfiguration_value_check" CHECK (jsonb_typeof("value") = 'object')
);
CREATE TABLE "ConfigurationRevision" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "section" VARCHAR(30) NOT NULL,
  "version" INTEGER NOT NULL CHECK ("version" >= 1),
  "value" JSONB NOT NULL,
  "actorId" INTEGER,
  "actorName" VARCHAR(100) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "ConfigurationRevision_section_version_key" ON "ConfigurationRevision" ("section", "version");
CREATE INDEX "ConfigurationRevision_section_createdAt_idx" ON "ConfigurationRevision" ("section", "createdAt");

-- Grant new capabilities only to the existing Owner role; preserve all other grants.
INSERT INTO "Permission" ("id", "name")
SELECT 'system-config:' || key, key FROM unnest(ARRAY[
  'maintenance:read','maintenance:manage','maintenance:bypass',
  'security:read','security:manage','system:read','system:manage',
  'mail:read','mail:manage','backup:read','backup:create','backup:download','backup:restore'
]) AS keys(key) ON CONFLICT ("name") DO NOTHING;
INSERT INTO "_PermissionToRole" ("A", "B")
SELECT p."id", r."id" FROM "Permission" p CROSS JOIN "Role" r
WHERE r."name" = 'Owner' AND p."name" = ANY(ARRAY[
  'maintenance:read','maintenance:manage','maintenance:bypass','security:read','security:manage',
  'system:read','system:manage','mail:read','mail:manage','backup:read','backup:create','backup:download','backup:restore'
]) ON CONFLICT DO NOTHING;
