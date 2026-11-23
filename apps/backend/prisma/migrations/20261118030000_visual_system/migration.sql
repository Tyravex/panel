
-- AlterTable
ALTER TABLE "Service" ADD COLUMN     "artworkChoiceId" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "selectedThemeId" TEXT;

-- CreateTable
CREATE TABLE "PanelTheme" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" VARCHAR(500),
    "source" TEXT NOT NULL,
    "tokens" JSONB NOT NULL,
    "isEnabled" BOOLEAN NOT NULL DEFAULT false,
    "userSelectable" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "pluginId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PanelTheme_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ThemeSettings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "defaultThemeId" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ThemeSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ArtworkAsset" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "sha256" TEXT NOT NULL,
    "bytes" INTEGER NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "mime" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ArtworkAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ArtworkChoice" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "targetKind" TEXT NOT NULL,
    "targetKey" TEXT NOT NULL,
    "bannerAssetId" TEXT,
    "iconAssetId" TEXT,
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ArtworkChoice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PanelTheme_key_key" ON "PanelTheme"("key");

-- CreateIndex
CREATE INDEX "PanelTheme_isEnabled_userSelectable_idx" ON "PanelTheme"("isEnabled", "userSelectable");

-- CreateIndex
CREATE INDEX "PanelTheme_pluginId_idx" ON "PanelTheme"("pluginId");

-- CreateIndex
CREATE UNIQUE INDEX "ArtworkAsset_sha256_key" ON "ArtworkAsset"("sha256");

-- CreateIndex
CREATE INDEX "ArtworkChoice_targetKind_targetKey_isEnabled_idx" ON "ArtworkChoice"("targetKind", "targetKey", "isEnabled");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_selectedThemeId_fkey" FOREIGN KEY ("selectedThemeId") REFERENCES "PanelTheme"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Service" ADD CONSTRAINT "Service_artworkChoiceId_fkey" FOREIGN KEY ("artworkChoiceId") REFERENCES "ArtworkChoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PanelTheme" ADD CONSTRAINT "PanelTheme_pluginId_fkey" FOREIGN KEY ("pluginId") REFERENCES "Plugin"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ThemeSettings" ADD CONSTRAINT "ThemeSettings_defaultThemeId_fkey" FOREIGN KEY ("defaultThemeId") REFERENCES "PanelTheme"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArtworkChoice" ADD CONSTRAINT "ArtworkChoice_bannerAssetId_fkey" FOREIGN KEY ("bannerAssetId") REFERENCES "ArtworkAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ArtworkChoice" ADD CONSTRAINT "ArtworkChoice_iconAssetId_fkey" FOREIGN KEY ("iconAssetId") REFERENCES "ArtworkAsset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER TABLE "PanelTheme" ADD CONSTRAINT "PanelTheme_source_check" CHECK ("source" IN ('BUILTIN','CUSTOM','PLUGIN'));
ALTER TABLE "ArtworkChoice" ADD CONSTRAINT "ArtworkChoice_target_check" CHECK ("targetKind" IN ('CATEGORY','EGG','PROFILE','SERVICE'));
CREATE UNIQUE INDEX "ArtworkChoice_default_target" ON "ArtworkChoice" ("targetKind", "targetKey") WHERE "isDefault" AND "isEnabled";
INSERT INTO "PanelTheme" ("id","key","name","source","tokens","isEnabled","userSelectable","updatedAt") VALUES ('tyravex-default','tyravex','Tyravex','BUILTIN','{"background": "#0b0d14", "surface": "#151a27", "surfaceElevated": "#1b2233", "border": "#293247", "primary": "#7791ff", "accent": "#a58bff", "textPrimary": "#f4f6ff", "textSecondary": "#9ca8bf", "success": "#22c55e", "warning": "#f59e0b", "danger": "#ef4444", "radius": 16}'::jsonb,true,true,NOW());
INSERT INTO "PanelTheme" ("id","key","name","source","tokens","isEnabled","userSelectable","updatedAt") VALUES ('tyravex-midnight','midnight','Midnight','BUILTIN','{"background": "#070f1c", "surface": "#0e1d30", "surfaceElevated": "#15283e", "border": "#29435f", "primary": "#56b7ef", "accent": "#8c9aff", "textPrimary": "#f4f6ff", "textSecondary": "#9ca8bf", "success": "#22c55e", "warning": "#f59e0b", "danger": "#ef4444", "radius": 18}'::jsonb,true,true,NOW());
INSERT INTO "PanelTheme" ("id","key","name","source","tokens","isEnabled","userSelectable","updatedAt") VALUES ('tyravex-graphite','graphite','Graphite','BUILTIN','{"background": "#101214", "surface": "#1a1d21", "surfaceElevated": "#24282e", "border": "#39414a", "primary": "#a7b6d5", "accent": "#c3a6ef", "textPrimary": "#f4f6ff", "textSecondary": "#9ca8bf", "success": "#22c55e", "warning": "#f59e0b", "danger": "#ef4444", "radius": 12}'::jsonb,true,true,NOW());
INSERT INTO "ThemeSettings" ("id","defaultThemeId","updatedAt") VALUES (1,'tyravex-default',NOW());
