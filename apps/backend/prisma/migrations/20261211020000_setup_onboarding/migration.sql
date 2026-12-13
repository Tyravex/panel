BEGIN;
ALTER TABLE "PanelInstallation" ADD COLUMN "onboarding" JSONB NOT NULL DEFAULT '{}';
CREATE TABLE "PanelMailCredential" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "host" VARCHAR(253) NOT NULL,
    "username" VARCHAR(320) NOT NULL,
    "encryptedPassword" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PanelMailCredential_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PanelMailCredential_singleton_check" CHECK ("id" = 1)
);
COMMIT;
