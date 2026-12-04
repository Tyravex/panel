INSERT INTO "Permission" ("id","name") VALUES
 ('minecraft-teleport-any','service:minecraft:teleport:any'),
 ('minecraft-gameplay-any','service:minecraft:gameplay:any'),
 ('minecraft-give-any','service:minecraft:give:any'),
 ('minecraft-extensions-any','service:minecraft:extensions:any')
ON CONFLICT ("name") DO NOTHING;
INSERT INTO "_PermissionToRole" ("A","B")
SELECT p."id",r."id" FROM "Role" r CROSS JOIN "Permission" p
WHERE r."name"='Owner' AND p."name" IN
 ('service:minecraft:teleport:any','service:minecraft:gameplay:any','service:minecraft:give:any','service:minecraft:extensions:any')
ON CONFLICT DO NOTHING;
