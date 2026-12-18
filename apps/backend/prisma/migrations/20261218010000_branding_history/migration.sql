CREATE TABLE "PanelBrandingHistory" (
  "id" TEXT NOT NULL,
  "actorId" INTEGER,
  "reason" VARCHAR(16) NOT NULL,
  "restoredFromId" TEXT,
  "panelName" VARCHAR(60) NOT NULL,
  "shortName" VARCHAR(24),
  "loginBackgroundHash" VARCHAR(64),
  "loginBackgroundDim" INTEGER NOT NULL DEFAULT 65,
  "footerLinks" JSONB NOT NULL DEFAULT '[]',
  "logoHash" VARCHAR(64),
  "iconHash" VARCHAR(64),
  "brandingUpdatedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PanelBrandingHistory_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PanelBrandingHistory_reason_check" CHECK ("reason" IN ('INITIAL', 'UPDATE', 'RESTORE')),
  CONSTRAINT "PanelBrandingHistory_name_check" CHECK (length(btrim("panelName")) BETWEEN 1 AND 60),
  CONSTRAINT "PanelBrandingHistory_short_name_check" CHECK ("shortName" IS NULL OR length(btrim("shortName")) BETWEEN 1 AND 24),
  CONSTRAINT "PanelBrandingHistory_logo_check" CHECK ("logoHash" IS NULL OR "logoHash" ~ '^[a-f0-9]{64}$'),
  CONSTRAINT "PanelBrandingHistory_icon_check" CHECK ("iconHash" IS NULL OR "iconHash" ~ '^[a-f0-9]{64}$'),
  CONSTRAINT "PanelBrandingHistory_background_check" CHECK ("loginBackgroundHash" IS NULL OR "loginBackgroundHash" ~ '^[a-f0-9]{64}$'),
  CONSTRAINT "PanelBrandingHistory_dim_check" CHECK ("loginBackgroundDim" BETWEEN 0 AND 90),
  CONSTRAINT "PanelBrandingHistory_links_check" CHECK (jsonb_typeof("footerLinks") = 'array' AND jsonb_array_length("footerLinks") <= 3),
  CONSTRAINT "PanelBrandingHistory_restore_check" CHECK (("reason" = 'RESTORE') = ("restoredFromId" IS NOT NULL))
);

CREATE INDEX "PanelBrandingHistory_createdAt_id_idx" ON "PanelBrandingHistory"("createdAt", "id");
