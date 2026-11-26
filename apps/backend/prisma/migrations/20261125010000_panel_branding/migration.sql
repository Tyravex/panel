CREATE TABLE "PanelBrandingSettings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "panelName" VARCHAR(60) NOT NULL,
    "logoHash" VARCHAR(64),
    "iconHash" VARCHAR(64),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PanelBrandingSettings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PanelBrandingSettings_singleton_check" CHECK ("id" = 1),
    CONSTRAINT "PanelBrandingSettings_name_check" CHECK (length(btrim("panelName")) BETWEEN 1 AND 60),
    CONSTRAINT "PanelBrandingSettings_logo_check" CHECK ("logoHash" IS NULL OR "logoHash" ~ '^[a-f0-9]{64}$'),
    CONSTRAINT "PanelBrandingSettings_icon_check" CHECK ("iconHash" IS NULL OR "iconHash" ~ '^[a-f0-9]{64}$')
);
