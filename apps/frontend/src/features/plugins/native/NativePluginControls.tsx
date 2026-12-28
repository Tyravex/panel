import { pluginCompatibility } from "../sdk/compatibility";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { Modal } from "@/shared/ui/dialog/Modal";
import { getFrontendPlugin, getBundledFrontendPlugin, notifyPluginsChanged } from "../sdk/registry";
import { PluginBoundary } from "../sdk/PluginBoundary";
import { newerNativeVersion } from "./nativePluginVersions";
import { nativePluginsApi } from "./nativePlugins";
import type { PluginRecord } from "../api/pluginsApi";
import { PluginToggleModal } from "../components/PluginToggleModal";
import { PluginUninstallModal } from "../components/PluginUninstallModal";
import { usePluginManagementTranslation } from "../i18n/pluginManagement";
import { NativePluginLifecycleModal } from "./NativePluginLifecycleModal";

export function NativePluginControls({
  plugin,
  onChanged,
}: {
  plugin: PluginRecord;
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const { t: nativeT } = usePluginManagementTranslation();
  const definition = getFrontendPlugin(plugin.id);
  const compatible = pluginCompatibility(getBundledFrontendPlugin(plugin.id)?.manifest.compatibility).compatible;
  const actor = useAuthStore((state) => state.user);
  const client = useQueryClient();
  const [dialog, setDialog] = useState<
    "toggle" | "uninstall" | "upgrade" | "preview" | null
  >(null);
  const query = useQuery({
    queryKey: ["local-plugins", actor?.id],
    queryFn: nativePluginsApi.catalog,
    enabled: !!actor?.permissions.includes("plugin:read"),
    retry: false,
  });
  const compiled = query.data?.find((entry) => entry.manifest.id === plugin.id)
    ?.manifest.version;
  const stable = plugin.status === "INSTALLED" || plugin.status === "DISABLED";
  const canManage = actor?.permissions.includes("plugin:manage");
  const canDelete = actor?.permissions.includes("plugin:delete");
  const close = () => setDialog(null);
  const changed = () => {
    void client.invalidateQueries({ queryKey: ["local-plugins"] });
    notifyPluginsChanged();
    onChanged();
  };
  return (
    <section className="space-y-4 rounded-xl border border-border-subtle p-5">
      <h2 className="font-semibold">{nativeT("manage")}</h2>
      <p className="text-sm text-text-secondary">{nativeT("nativeHelp")}</p>
      {!compatible && <p role="status" className="text-sm text-amber-300">{nativeT("compatibilityUnsupported")}</p>}
      <div className="flex flex-wrap gap-2">
        {definition?.previewLink && <Link to={definition.previewLink.href} className="rounded-xl border border-border-subtle px-4 py-2 text-sm">{definition.previewLink.label(t)}</Link>}
        {definition?.extraActions && <PluginBoundary key={`${plugin.id}:actions`}><definition.extraActions plugin={plugin}/></PluginBoundary>}
        {definition?.Preview && <button type="button" className="rounded-xl border border-border-subtle px-4 py-2 text-sm" onClick={()=>setDialog("preview")}>{nativeT("preview")}</button>}
        {stable && canManage && (plugin.status === "INSTALLED" || compatible) && (
          <button
            type="button"
            className="rounded-xl border border-border-subtle px-4 py-2 text-sm"
            onClick={() => setDialog("toggle")}
          >
            {t(
              plugin.status === "INSTALLED"
                ? "adminPlugins.actions.disable"
                : "adminPlugins.actions.enable",
            )}
          </button>
        )}
        {stable &&
          compiled &&
          newerNativeVersion(compiled, plugin.version) &&
          compatible &&
          canManage && (
            <button
              type="button"
              className="rounded-xl bg-primary px-4 py-2 text-sm text-white"
              onClick={() => setDialog("upgrade")}
            >
              {nativeT("upgrade")}
            </button>
          )}
        {canDelete && (
          <button
            type="button"
            disabled={plugin.status !== "DISABLED"}
            title={
              plugin.status !== "DISABLED" ? nativeT("disableFirst") : undefined
            }
            className="rounded-xl border border-rose-400/30 px-4 py-2 text-sm text-rose-300 disabled:opacity-40"
            onClick={() => setDialog("uninstall")}
          >
            {t("adminPlugins.actions.uninstall")}
          </button>
        )}
      </div>
      {definition?.Details && <PluginBoundary key={`${plugin.id}:details`}><definition.Details plugin={plugin} onChanged={changed}/></PluginBoundary>}
      <PluginToggleModal
        plugin={dialog === "toggle" ? plugin : null}
        onClose={close}
        onChanged={changed}
      />
      <PluginUninstallModal
        plugin={dialog === "uninstall" ? plugin : null}
        onClose={close}
        onChanged={changed}
      />
      {dialog === "upgrade" && (
        <NativePluginLifecycleModal
          plugin={plugin}
          action="upgrade"
          onClose={close}
          onChanged={changed}
        />
      )}
      <Modal
        open={dialog === "preview"}
        onClose={close}
        title={definition?.previewTitle?.(t) ?? nativeT("preview")}
      >
        {definition?.Preview && <PluginBoundary key={`${plugin.id}:preview`}><definition.Preview /></PluginBoundary>}
      </Modal>
    </section>
  );
}
