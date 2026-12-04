INSERT INTO "Permission" ("id","name") VALUES
 ('minecraft-moderate-any','service:minecraft:moderate:any'),
 ('minecraft-op-any','service:minecraft:op:any'),
 ('minecraft-world-delete-any','service:minecraft:worlds:delete:any')
ON CONFLICT ("name") DO NOTHING;
INSERT INTO "_PermissionToRole" ("A","B")
SELECT p."id",r."id" FROM "Role" r CROSS JOIN "Permission" p
WHERE r."name"='Owner' AND p."name" IN ('service:minecraft:moderate:any','service:minecraft:op:any','service:minecraft:worlds:delete:any')
ON CONFLICT DO NOTHING;
