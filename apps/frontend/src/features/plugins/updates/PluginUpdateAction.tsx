import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { resolvePluginPresentation, type PluginUpdatePreview } from "@shared/types";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { Modal } from "@/shared/ui/dialog/Modal";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
import { pluginsApi, type PluginRecord } from "../api/pluginsApi";
import { PluginCatalogUpdate } from "./catalog/PluginCatalogUpdate";

export function PluginUpdateAction({
  plugin,
  onUpdated,
}: {
  plugin: PluginRecord;
  onUpdated?: () => void;
}) {
  const { t, i18n } = useTranslation();
  const client = useQueryClient();
  const allowed = useAuthStore((state) =>
    ["plugin:read", "plugin:manage"].every((permission) =>
      state.user?.permissions?.includes(permission),
    ),
  );
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PluginUpdatePreview | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  if (
    !allowed ||
    !["LANGUAGE", "THEME"].includes(plugin.type) ||
    !["INSTALLED", "DISABLED"].includes(plugin.status)
  )
    return null;
  const inspect = async (selected: File | null) => {
    setPreview(null);
    setError("");
    setSuccess("");
    setFile(null);
    if (!selected) return;
    if (
      !selected.name.toLowerCase().endsWith(".zip") ||
      selected.size < 1 ||
      selected.size > 20 * 1024 * 1024
    ) {
      setError(t("adminPlugins.update.invalidFile"));
      return;
    }
    setBusy(true);
    try {
      setPreview(await pluginsApi.previewUpdate(plugin.id, selected));
      setFile(selected);
    } catch (reason) {
      setError(getApiErrorMessage(reason));
    } finally {
      setBusy(false);
    }
  };
  const update = async () => {
    if (!file || !preview || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await pluginsApi.updatePackage(plugin.id, file, preview);
      setSuccess(result.version);
      setPreview(null);
      setFile(null);
      void client.invalidateQueries({ queryKey: ["themes"] });
    } catch (reason) {
      setPreview(null);
      setFile(null);
      setError(getApiErrorMessage(reason));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <button
        type="button"
        className="rounded-lg border border-primary/30 px-3 py-2 text-sm text-primary"
        onClick={() => {
          setOpen(true);
          setError("");
          setSuccess("");
          setPreview(null);
          setFile(null);
        }}
      >
        {t("adminPlugins.update.action")}
      </button>
      <Modal
        open={open}
        title={t("adminPlugins.update.title")}
        description={`${resolvePluginPresentation(plugin.id, i18n?.resolvedLanguage ?? i18n?.language ?? "en", plugin.presentation, plugin).name} · v${plugin.version}`}
        busy={busy}
        onClose={() => {
          setOpen(false);
          if (success) onUpdated?.();
        }}
      >
        <div className="space-y-5">
          <p className="break-all font-mono text-xs text-text-secondary">
            {plugin.id}
          </p>
          {!success && (
            <PluginCatalogUpdate
              id={plugin.id}
              version={plugin.version}
              busy={busy}
              onBusy={setBusy}
              onUpdated={setSuccess}
            />
          )}
          {!success && (
            <div className="space-y-4">
              <h3 className="font-semibold">
                {t("adminPlugins.catalogUpdates.manual")}
              </h3>
              <p className="text-sm text-text-secondary">
                {t("adminPlugins.update.help")}
              </p>
              <label className="block space-y-2">
                <span className="font-medium">
                  {t("adminPlugins.update.package")}
                </span>
                <input
                  type="file"
                  accept=".zip,application/zip"
                  disabled={busy}
                  className="block w-full rounded-xl border border-border-subtle p-3"
                  onChange={(event) => {
                    const selected = event.target.files?.[0] ?? null;
                    event.target.value = "";
                    void inspect(selected);
                  }}
                />
              </label>
              {busy && <p role="status">{t("common.loading")}</p>}
              {error && (
                <p role="alert" className="text-rose-300">
                  {error}
                </p>
              )}
              {preview && (
                <div className="space-y-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
                  <p className="text-lg font-semibold">
                    v{preview.installedVersion} → v{preview.availableVersion}
                  </p>
                  <p className="break-all font-mono text-xs text-text-secondary">
                    SHA-256: {preview.sha256}
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void update()}
                    className="rounded-xl bg-primary px-5 py-3 text-white disabled:opacity-40"
                  >
                    {t("adminPlugins.update.confirm")}
                  </button>
                </div>
              )}
            </div>
          )}
          {success && (
            <p role="status" className="text-emerald-300">
              {t("adminPlugins.update.success", { version: success })}
            </p>
          )}
        </div>
      </Modal>
    </>
  );
}
