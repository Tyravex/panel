import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { isAxiosError } from "axios";
import {
  resolvePluginPresentation,
  type MarketplacePlugin,
} from "@shared/types";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { Modal } from "@/shared/ui/dialog/Modal";
import { toast } from "@/shared/ui/toast";
import { pluginsApi } from "../../api/pluginsApi";
import { usePluginManagementTranslation } from "../../i18n/pluginManagement";

type Props = {
  plugin: MarketplacePlugin;
  onClose(): void;
  onInstalled(): void;
};
export function CatalogPluginInstallModal(props: Props) {
  const sessionKey = useAuthStore(
    (state) => `${state.user?.id}:${state.sessionVersion}`,
  );
  return (
    <CatalogInstallDialog
      key={`${sessionKey}:${props.plugin.id}:${props.plugin.version}:${props.plugin.sha256}`}
      {...props}
    />
  );
}
function CatalogInstallDialog({ plugin, onClose, onInstalled }: Props) {
  const { t, i18n } = useTranslation();
  const { t: label } = usePluginManagementTranslation();
  const actor = useAuthStore((state) => state.user);
  const session = useAuthStore((state) => state.sessionVersion);
  const scope = `${actor?.id}:${session}:${plugin.id}:${plugin.version}:${plugin.sha256}`;
  const currentScope = useRef(scope);
  useEffect(() => {
    currentScope.current = scope;
    return () => {
      currentScope.current = "";
    };
  }, [scope]);
  const request = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<
    "catalogChanged" | "catalogInstallFailed" | null
  >(null);
  const presentation = resolvePluginPresentation(
    plugin.id,
    i18n.resolvedLanguage ?? i18n.language,
    plugin.presentation,
    plugin,
  );
  const allowed =
    !!actor?.permissions.includes("plugin:read") &&
    actor.permissions.includes("plugin:manage");
  const install = async () => {
    if (!allowed || request.current) return;
    request.current = true;
    const requestScope = scope;
    setBusy(true);
    setError(null);
    try {
      await pluginsApi.installFromCatalog(plugin.id, {
        version: plugin.version,
        sha256: plugin.sha256.toLowerCase(),
      });
      if (currentScope.current !== requestScope) return;
      onInstalled();
      toast.success(label("catalogInstalled"), {
        description: `${presentation.name} · ${plugin.version}`,
      });
      onClose();
    } catch (reason) {
      if (currentScope.current === requestScope) {
        const code = isAxiosError(reason)
          ? reason.response?.data?.message
          : null;
        setError(
          code === "PLUGIN_CATALOG_CHANGED"
            ? "catalogChanged"
            : "catalogInstallFailed",
        );
      }
    } finally {
      request.current = false;
      if (currentScope.current === requestScope) setBusy(false);
    }
  };
  return (
    <Modal
      open
      busy={busy}
      onClose={onClose}
      title={label("marketplaceInstall")}
      description={presentation.name}
    >
      <div className="space-y-4">
        <p className="text-sm text-text-secondary">
          {label("catalogInstallHelp")}
        </p>
        <dl className="space-y-2 rounded-xl border border-border-subtle bg-surface p-4 text-sm">
          <div className="flex justify-between gap-4">
            <dt>{t("adminPlugins.version")}</dt>
            <dd className="font-mono">{plugin.version}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt>{label("sourceRepository")}</dt>
            <dd>{label("marketplaceOfficial")}</dd>
          </div>
        </dl>
        {error && (
          <p role="alert" className="text-sm text-rose-300">
            {label(error)}
          </p>
        )}
        <div className="flex justify-end gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-xl border border-border-subtle px-4 py-2 text-sm disabled:opacity-40"
          >
            {t("common.cancel")}
          </button>
          <button
            type="button"
            disabled={busy || !allowed}
            onClick={() => void install()}
            className="rounded-xl bg-primary px-4 py-2 text-sm text-white disabled:opacity-40"
          >
            {busy ? t("common.loading") : label("marketplaceInstall")}
          </button>
        </div>
      </div>
    </Modal>
  );
}
