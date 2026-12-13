CREATE TABLE "PanelInstallation" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "defaultLanguage" VARCHAR(8) NOT NULL,
    "timeZone" VARCHAR(100) NOT NULL,
    "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PanelInstallation_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PanelInstallation_singleton_check" CHECK ("id" = 1),
    CONSTRAINT "PanelInstallation_language_check" CHECK ("defaultLanguage" IN ('en', 'pl'))
);
