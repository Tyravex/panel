import { useRequestScope } from "@/shared/lib/state/useRequestScope";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { DialogFrame } from "@/shared/ui/dialog/DialogFrame";
import { resolvePluginPresentation } from "@shared/types";
import axios from "axios";
import { Power, PowerOff, X } from "lucide-react";
import { useScopedState } from "@/shared/lib/state/useScopedState";
import { useTranslation } from "react-i18next";
import { refreshNativePluginAccess } from "../native/refreshNativePluginAccess";
import { pluginCompatibility } from "../sdk/compatibility";
import { getBundledFrontendPlugin } from "../sdk/registry";

import { pluginsApi, type PluginRecord } from "../api/pluginsApi";

interface PluginToggleModalProps {
  plugin: PluginRecord | null;
  onClose: () => void;
  onChanged: () => void;
}

const getErrorKey = (error: unknown): string => {
  if (!axios.isAxiosError(error)) {
    return "generic";
  }

  switch (error.response?.status) {
    case 401:
      return "unauthorized";
    case 403:
      return "forbidden";
    case 404:
      return "notFound";
    case 409:
      return "conflict";
    default:
      return "generic";
  }
};

export const PluginToggleModal = ({
  plugin,
  onClose,
  onChanged,
}: PluginToggleModalProps) => {
  const { t, i18n } = useTranslation();
  const actor = useAuthStore((state) => state.user);
  const session = useAuthStore((state) => state.sessionVersion);
  const scope = `${actor?.id}:${session}:${plugin?.id}`;
  const currentScope = useRequestScope(scope);
  const canAct =
    !!actor?.permissions.includes("plugin:read") &&
    !!actor.permissions.includes("plugin:manage") &&
    (plugin?.status === "INSTALLED" ||
      pluginCompatibility(
        getBundledFrontendPlugin(plugin?.id ?? "")?.manifest.compatibility,
      ).compatible);
  const [submitting, setSubmitting] = useScopedState(
    [scope, plugin?.status],
    false,
  );
  const [errorKey, setErrorKey] = useScopedState<string | null>(
    [scope, plugin?.status],
    null,
  );

  const isEnabled = plugin?.status === "INSTALLED";

  if (!plugin) {
    return null;
  }

  const handleSubmit = async () => {
    if (
      submitting ||
      !canAct ||
      !["INSTALLED", "DISABLED"].includes(plugin.status)
    ) {
      return;
    }

    setSubmitting(true);
    setErrorKey(null);
    const requestScope = scope;

    try {
      if (isEnabled) {
        await pluginsApi.disable(plugin.id);
      } else {
        await pluginsApi.enable(plugin.id);
      }

      if (requestScope !== currentScope.current) return;
      onChanged();
      await refreshNativePluginAccess(plugin.id).catch((reason) =>
        console.error("Failed to refresh native plugin access:", reason),
      );
      if (requestScope !== currentScope.current) return;
      onClose();
    } catch (error) {
      if (requestScope === currentScope.current)
        setErrorKey(getErrorKey(error));
    } finally {
      if (requestScope === currentScope.current) setSubmitting(false);
    }
  };

  return (
    <DialogFrame
      open
      onClose={onClose}
      busy={submitting}
      role="dialog"
      labelledBy="plugin-toggle-title"
      className="w-full max-w-md rounded-2xl border border-border-subtle bg-[#171b26] p-6 shadow-2xl"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          {isEnabled ? (
            <PowerOff size={22} className="text-amber-400" />
          ) : (
            <Power size={22} className="text-green-400" />
          )}

          <h2 id="plugin-toggle-title" className="text-xl font-semibold">
            {t(
              isEnabled
                ? "adminPlugins.toggle.disableTitle"
                : "adminPlugins.toggle.enableTitle",
            )}
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          aria-label={t("adminPlugins.toggle.cancel")}
          className="rounded-lg p-1 text-text-secondary hover:bg-white/10 disabled:opacity-50"
        >
          <X size={20} />
        </button>
      </div>

      <p className="mt-4 break-all text-sm font-medium">
        {
          resolvePluginPresentation(
            plugin.id,
            i18n?.resolvedLanguage ?? i18n?.language ?? "en",
            plugin.presentation,
            plugin,
          ).name
        }
      </p>
      <p className="mt-1 break-all font-mono text-xs text-text-secondary">
        {plugin.id}
      </p>

      <p className="mt-2 text-sm text-text-secondary">
        {t(
          isEnabled
            ? "adminPlugins.toggle.disableDescription"
            : "adminPlugins.toggle.enableDescription",
        )}
      </p>

      {errorKey && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300"
        >
          {t(`adminPlugins.toggle.errors.${errorKey}`)}
        </div>
      )}

      <div className="mt-6 flex justify-end gap-3">
        <button
          type="button"
          disabled={submitting}
          onClick={onClose}
          className="rounded-xl border border-border-subtle px-4 py-2 text-sm disabled:opacity-50"
        >
          {t("adminPlugins.toggle.cancel")}
        </button>

        <button
          type="button"
          disabled={submitting || !canAct}
          onClick={() => void handleSubmit()}
          className="rounded-xl bg-primary px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          {submitting
            ? t("adminPlugins.toggle.processing")
            : t(
                isEnabled
                  ? "adminPlugins.actions.disable"
                  : "adminPlugins.actions.enable",
              )}
        </button>
      </div>
    </DialogFrame>
  );
};
