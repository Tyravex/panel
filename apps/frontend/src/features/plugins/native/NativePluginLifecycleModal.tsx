import { getBundledFrontendPlugin } from "../sdk/registry";
import { pluginCompatibility } from "../sdk/compatibility";
import { useEffect, useRef, useState } from "react";
import { resolvePluginPresentation } from "@shared/types";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { Modal } from "@/shared/ui/dialog/Modal";
import type { PluginRecord } from "../api/pluginsApi";
import { usePluginManagementTranslation } from "../i18n/pluginManagement";
import { nativePluginsApi } from "./nativePlugins";
import { refreshNativePluginAccess } from "./refreshNativePluginAccess";

type Props = {
  plugin: Pick<
    PluginRecord,
    "id" | "version" | "name" | "description" | "presentation"
  > & { status?: PluginRecord["status"] };
  action: "install" | "uninstall" | "upgrade";
  onClose: () => void;
  onChanged: () => void;
};

export function NativePluginLifecycleModal(props: Props) {
  const sessionKey = useAuthStore(
    (state) => `${state.user?.id}:${state.sessionVersion}`,
  );
  // A new operation/session gets fresh form state; a late response cannot reuse the previous dialog.
  return (
    <NativePluginLifecycleDialog
      key={`${sessionKey}:${props.plugin.id}:${props.plugin.version}:${props.action}`}
      {...props}
    />
  );
}

function NativePluginLifecycleDialog({
  plugin,
  action,
  onClose,
  onChanged,
}: Props) {
  const { t, i18n } = useTranslation();
  const { t: nativeT } = usePluginManagementTranslation();
  const actor = useAuthStore((state) => state.user);
  const session = useAuthStore((state) => state.sessionVersion);
  const scope = `${actor?.id}:${session}:${plugin.id}:${action}`;
  const currentScope = useRef(scope);
  useEffect(() => {
    currentScope.current = scope;
    return () => {
      currentScope.current = "";
    };
  }, [scope]);
  const client = useQueryClient();
  const [confirmation, setConfirmation] = useState("");
  const [deleteData, setDeleteData] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const presentation = resolvePluginPresentation(
    plugin.id,
    i18n.resolvedLanguage ?? i18n.language,
    plugin.presentation,
    plugin,
  );
  const compatible = pluginCompatibility(
    getBundledFrontendPlugin(plugin.id)?.manifest.compatibility,
  ).compatible;
  const canAct =
    (action !== "install" || !!getBundledFrontendPlugin(plugin.id)) &&
    (action === "uninstall" || compatible) &&
    !!actor?.permissions.includes("plugin:read") &&
    !!actor.permissions.includes(
      action === "uninstall" ? "plugin:delete" : "plugin:manage",
    );
  const disabled = action === "uninstall" && plugin.status !== "DISABLED";
  const needsIdentifier = action === "uninstall";
  const confirmed = !needsIdentifier || confirmation === plugin.id;
  const run = async () => {
    if (busy || disabled || !canAct || !confirmed) return;
    const requestScope = scope;
    setBusy(true);
    setError(false);
    try {
      if (action === "uninstall")
        await nativePluginsApi.uninstall(plugin.id, confirmation, deleteData);
      else if (action === "install")
        await nativePluginsApi.install(plugin.id, plugin.id);
      else await nativePluginsApi.upgrade(plugin.id, plugin.id);
      if (requestScope !== currentScope.current) return;
      await client.invalidateQueries({ queryKey: ["local-plugins"] });
      await client.invalidateQueries({ queryKey: ["installed-plugins"] });
      if (requestScope !== currentScope.current) return;
      onChanged();
      await refreshNativePluginAccess(plugin.id).catch((reason) =>
        console.error("Failed to refresh native plugin access:", reason),
      );
      if (requestScope !== currentScope.current) return;
      onClose();
    } catch {
      if (requestScope === currentScope.current) setError(true);
    } finally {
      if (requestScope === currentScope.current) setBusy(false);
    }
  };
  return (
    <Modal
      open
      busy={busy}
      onClose={onClose}
      title={
        action === "uninstall"
          ? t("adminPlugins.uninstall.title")
          : nativeT(action === "install" ? "marketplaceInstall" : "upgrade")
      }
      description={presentation.name}
    >
      <div className="space-y-4">
        <p className="text-sm text-text-secondary">
          {action === "uninstall"
            ? nativeT("preserveData")
            : nativeT(
                action === "install" ? "marketplaceInstallHelp" : "upgradeHelp",
              )}
        </p>
        {disabled && (
          <p role="note" className="text-rose-300">
            {nativeT("disableFirst")}
          </p>
        )}
        <p className="text-xs text-text-secondary">
          {nativeT("identifier")}: <code>{plugin.id}</code>
        </p>
        <p className="text-sm text-text-secondary">
          {t("adminPlugins.version")}: {plugin.version}
        </p>
        {needsIdentifier && (
          <label className="block space-y-2">
            <span>{t("adminPlugins.uninstall.confirmLabel")}</span>
            <input
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              disabled={busy || disabled}
              autoComplete="off"
              spellCheck={false}
              className="w-full rounded-xl border border-border-subtle bg-background p-3"
            />
          </label>
        )}
        {action === "uninstall" && (
          <label className="flex items-center gap-2 text-sm text-rose-300">
            <input
              type="checkbox"
              checked={deleteData}
              disabled={busy || disabled}
              onChange={(event) => setDeleteData(event.target.checked)}
            />
            {nativeT("deleteData")}
          </label>
        )}
        {error && (
          <p role="alert" className="text-rose-300">
            {t("adminPlugins.uninstall.errors.generic")}
          </p>
        )}
        <button
          type="button"
          disabled={busy || disabled || !canAct || !confirmed}
          onClick={() => void run()}
          className="rounded-xl bg-primary px-4 py-2 text-white disabled:opacity-40"
        >
          {busy
            ? t("common.loading")
            : needsIdentifier
              ? t("common.confirm")
              : nativeT(
                  action === "install" ? "marketplaceInstall" : "upgrade",
                )}
        </button>
      </div>
    </Modal>
  );
}
