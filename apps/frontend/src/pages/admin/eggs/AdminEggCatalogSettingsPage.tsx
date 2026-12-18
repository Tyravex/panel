import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { EggsNavigation } from "@/features/eggs/components/EggsNavigation";
import { EggUpdateSettingsEditor } from "@/features/eggs/settings/components/EggUpdateSettingsEditor";
import { EggUpdateSettingsOverview } from "@/features/eggs/settings/components/EggUpdateSettingsOverview";
import { eggUpdateSettingsPath } from "@/features/admin-settings/config/settingsNavigation";
export function AdminEggCatalogSettingsPage({
  editing = false,
}: {
  editing?: boolean;
}) {
  const { t } = useTranslation();
  const [dirty, setDirty] = useState(false);
  useUnsavedChanges(dirty);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">
        {t("adminSettings.workspace.eggSettings")}
      </h1>
      <EggsNavigation />
      {editing ? (
        <>
          <Link className="text-sm text-primary" to={eggUpdateSettingsPath}>
            {t("adminSettings.overview.back")}
          </Link>
          <EggUpdateSettingsEditor onDirtyChange={setDirty} />
        </>
      ) : (
        <EggUpdateSettingsOverview />
      )}
    </div>
  );
}
