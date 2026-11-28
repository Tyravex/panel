-- An empty list preserves existing domain availability for all Eggs.
ALTER TABLE "DomainZone" ADD COLUMN "allowedEggKeys" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "DomainZone" ADD CONSTRAINT "DomainZone_egg_rules_limit" CHECK (cardinality("allowedEggKeys") <= 200);

INSERT INTO "Permission" ("id", "name")
SELECT 'network-domain-' || replace(name, ':', '-'), name
FROM (VALUES ('domain:read'), ('domain:manage'), ('network:read'), ('network:manage')) AS permissions(name)
ON CONFLICT ("name") DO NOTHING;

-- Preserve equivalent existing access; do not attach permissions to arbitrary users.
INSERT INTO "_PermissionToRole" ("A", "B")
SELECT permission."id", role."id"
FROM "Permission" permission CROSS JOIN "Role" role
WHERE permission."name" IN ('domain:read', 'domain:manage', 'network:read', 'network:manage')
AND (
  role."name" = 'Owner'
  OR (permission."name" = 'domain:read'
    AND EXISTS (SELECT 1 FROM "_PermissionToRole" link JOIN "Permission" old ON old."id" = link."A" WHERE link."B" = role."id" AND old."name" = 'settings:read')
    AND EXISTS (SELECT 1 FROM "_PermissionToRole" link JOIN "Permission" old ON old."id" = link."A" WHERE link."B" = role."id" AND old."name" = 'node:read'))
  OR (permission."name" = 'domain:manage' AND EXISTS (SELECT 1 FROM "_PermissionToRole" link JOIN "Permission" old ON old."id" = link."A" WHERE link."B" = role."id" AND old."name" = 'settings:manage'))
  OR (permission."name" = 'network:read' AND EXISTS (SELECT 1 FROM "_PermissionToRole" link JOIN "Permission" old ON old."id" = link."A" WHERE link."B" = role."id" AND old."name" IN ('node:read', 'service:read:any')))
  OR (permission."name" = 'network:manage' AND EXISTS (SELECT 1 FROM "_PermissionToRole" link JOIN "Permission" old ON old."id" = link."A" WHERE link."B" = role."id" AND old."name" IN ('node:manage', 'service:manage:any')))
)
ON CONFLICT DO NOTHING;
