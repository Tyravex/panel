import { useTranslation } from "react-i18next";
import type {
  MinecraftExtensionManagerView,
  MinecraftLocalExtension,
} from "@shared/types";

export function InstalledExtensions({
  view,
  kind,
  busy,
  onManage,
  onUpdate,
}: {
  view: MinecraftExtensionManagerView;
  kind: "mod" | "plugin";
  busy: boolean;
  onManage: (action: "REMOVE" | "ENABLE" | "DISABLE", path: string) => void;
  onUpdate: (file: MinecraftLocalExtension) => void;
}) {
  const { t, i18n } = useTranslation();
  const files = view.localFiles?.filter((file) => file.kind === kind) ?? [];
  const locked =
    busy || !view.canManage || !view.compatible || view.running === true;
  return (
    <div className="space-y-3">
      <p className="text-xs text-text-secondary">
        {t("services.minecraftExtensions.manualHelp")}
      </p>
      {files.length === 0 && (
        <p className="rounded-xl border border-dashed border-border-subtle p-6 text-sm text-text-secondary">
          {t("services.minecraftExtensions.inventoryEmpty")}
        </p>
      )}
      {files.map((file) => (
        <article
          key={file.path}
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface p-3"
        >
          <div className="min-w-0 flex-1">
            <h3 className="break-all text-sm font-medium">{file.filename}</h3>
            <p className="mt-1 text-xs text-text-secondary">
              {new Intl.NumberFormat(i18n.resolvedLanguage, {
                maximumFractionDigits: 1,
              }).format(file.size / 1048576)}{" "}
              MiB ·{" "}
              {t(
                `services.minecraftExtensions.${file.managed ? "managed" : "manual"}`,
              )}
              {file.versionId ? ` · ${file.versionId}` : ""}
            </p>
            <span
              className={`mt-1 inline-block text-xs ${file.enabled ? "text-emerald-300" : "text-red-300"}`}
            >
              {t(
                `services.minecraftExtensions.${file.enabled ? "enabled" : "disabled"}`,
              )}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {file.managed && file.projectId && (
              <button
                className="mc-button"
                disabled={locked}
                onClick={() => onUpdate(file)}
              >
                {t("services.minecraftExtensions.chooseVersion")}
              </button>
            )}
            <button
              className="mc-button"
              disabled={locked}
              onClick={() =>
                onManage(file.enabled ? "DISABLE" : "ENABLE", file.path)
              }
            >
              {t(
                `services.minecraftExtensions.actions.${file.enabled ? "DISABLE" : "ENABLE"}`,
              )}
            </button>
            <button
              className="mc-button text-red-300"
              disabled={locked}
              onClick={() => onManage("REMOVE", file.path)}
            >
              {t("services.minecraftExtensions.actions.REMOVE")}
            </button>
          </div>
        </article>
      ))}
    </div>
  );
}
