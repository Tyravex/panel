ALTER TABLE "PanelBrandingSettings"
  ADD COLUMN "shortName" VARCHAR(24),
  ADD COLUMN "loginBackgroundHash" VARCHAR(64),
  ADD COLUMN "loginBackgroundDim" INTEGER NOT NULL DEFAULT 65,
  ADD COLUMN "footerLinks" JSONB NOT NULL DEFAULT '[]';

ALTER TABLE "PanelBrandingSettings"
  ADD CONSTRAINT "PanelBrandingSettings_short_name_check" CHECK ("shortName" IS NULL OR length(btrim("shortName")) BETWEEN 1 AND 24),
  ADD CONSTRAINT "PanelBrandingSettings_background_check" CHECK ("loginBackgroundHash" IS NULL OR "loginBackgroundHash" ~ '^[a-f0-9]{64}$'),
  ADD CONSTRAINT "PanelBrandingSettings_dim_check" CHECK ("loginBackgroundDim" BETWEEN 0 AND 90),
  ADD CONSTRAINT "PanelBrandingSettings_links_check" CHECK (jsonb_typeof("footerLinks") = 'array' AND jsonb_array_length("footerLinks") <= 3);
