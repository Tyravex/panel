-- Public repository identity and the reviewed immutable commit; no repository credentials.
ALTER TABLE "ServiceEggConfiguration"
ADD COLUMN "projectRepositoryUrl" TEXT,
ADD COLUMN "projectRef" TEXT,
ADD COLUMN "projectCommit" TEXT,
ADD COLUMN "projectSubdirectory" TEXT;

ALTER TYPE "JobType" ADD VALUE 'START';
ALTER TYPE "JobType" ADD VALUE 'STOP';
