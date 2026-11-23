ALTER TABLE "ServiceEggConfiguration"
ADD COLUMN "sourceType" TEXT NOT NULL DEFAULT 'FILES',
ADD COLUMN "filesManifest" JSONB;

-- Existing pinned Git sources retain their installation behavior.
UPDATE "ServiceEggConfiguration"
SET "sourceType" = 'GIT'
WHERE "projectRepositoryUrl" IS NOT NULL;

ALTER TABLE "ServiceEggConfiguration"
ADD CONSTRAINT "ServiceEggConfiguration_sourceType_check"
CHECK ("sourceType" IN ('FILES', 'APPLICATION', 'GIT'));
