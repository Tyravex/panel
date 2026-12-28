import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, Package, Pencil, Power } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { Modal } from "@/shared/ui/dialog/Modal";
import { SettingsSummaryCard } from "@/features/admin-settings/components/SettingsSummaryCard";
import { eggUpdateSettingsEditPath } from "@/features/admin-settings/config/settingsNavigation";
import { eggUpdateSettingsApi } from "../api/eggUpdateSettings.api";

export function EggUpdateSettingsOverview() {
  const { t } = useTranslation(),
    user = useAuthStore((state) => state.user),
    version = useAuthStore((state) => state.sessionVersion),
    client = useQueryClient();
  const key = ["egg-update-settings-overview", user?.id, version];
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => eggUpdateSettingsApi.get(signal),
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const canManage = [
    "settings:manage",
    "egg-repository:sync",
    "egg:import",
  ].every((permission) => user?.permissions.includes(permission));
  const [target, setTarget] = useState<boolean | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  const save = async () => {
    if (target === null || busy || !canManage) return;
    setBusy(true);
    setError(false);
    try {
      const result = await eggUpdateSettingsApi.update(target);
      client.setQueryData(key, result);
      setTarget(null);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };
  const settings = query.data,
    ActionIcon = canManage ? Pencil : Eye;
  return (
    <>
      <SettingsSummaryCard
        title={t("eggs.automaticUpdates")}
        description={t("eggs.automaticUpdatesNote")}
        icon={Package}
        status={
          settings
            ? t(
                settings.enabled
                  ? "adminSettings.overview.enabled"
                  : "adminSettings.overview.disabled",
              )
            : undefined
        }
        tone={
          !settings ? "neutral" : settings.enabled ? "positive" : "negative"
        }
        actions={
          settings && (
            <>
              <Link
                to={eggUpdateSettingsEditPath}
                className="inline-flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-4 py-2.5 text-sm font-semibold text-primary"
              >
                <ActionIcon size={16} aria-hidden="true" />
                {t(
                  canManage
                    ? "adminSettings.overview.edit"
                    : "adminSettings.overview.details",
                )}
              </Link>
              {canManage && (
                <button
                  type="button"
                  className="inline-flex items-center gap-2 rounded-xl border border-border-subtle px-4 py-2.5 text-sm font-semibold text-primary"
                  onClick={() => {
                    setError(false);
                    setTarget(!settings.enabled);
                  }}
                >
                  <Power size={16} aria-hidden="true" />
                  {t(
                    settings.enabled
                      ? "adminSettings.overview.disable"
                      : "adminSettings.overview.enable",
                  )}
                </button>
              )}
            </>
          )
        }
      >
        {query.isPending ? (
          <p role="status">{t("common.loading")}</p>
        ) : query.isError ? (
          <div role="alert">
            <p>{t("adminSettings.configuration.error")}</p>
            <button
              type="button"
              onClick={() => void query.refetch()}
              className="mt-2 text-primary underline"
            >
              {t("common.refresh")}
            </button>
          </div>
        ) : settings ? (
          <div className="space-y-3">
            <p>
              {t("adminSettings.overview.eggInterval", {
                count: settings.intervalHours,
              })}
            </p>
            {settings.repositories.map((repository) => (
              <p key={repository.id} className="break-words">
                {repository.name} ·{" "}
                {t(
                  repository.status === "ENABLED"
                    ? "adminSettings.overview.enabled"
                    : "adminSettings.overview.disabled",
                )}
                {repository.lastSyncError && (
                  <span className="mt-1 block text-xs text-status-warning">
                    {t("eggs.syncFailed")}
                  </span>
                )}
              </p>
            ))}
            {!settings.repositories.length && (
              <p className="text-status-warning">
                {t("eggs.noOfficialRepository")}
              </p>
            )}
          </div>
        ) : null}
      </SettingsSummaryCard>
      <Modal
        open={target !== null}
        busy={busy}
        title={t("adminSettings.overview.confirmActivation")}
        description={t("eggs.automaticUpdatesNote")}
        onClose={() => {
          setTarget(null);
          setError(false);
        }}
      >
        <div className="space-y-4">
          <p>
            {t("eggs.automaticUpdates")}:{" "}
            <strong>
              {t(
                target
                  ? "adminSettings.overview.enabled"
                  : "adminSettings.overview.disabled",
              )}
            </strong>
          </p>
          {error && (
            <p role="alert" className="text-status-danger">
              {t("adminSettings.configuration.saveError")}
            </p>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => void save()}
            className="rounded-xl bg-primary px-5 py-2.5 text-white disabled:opacity-40"
          >
            {t(busy ? "common.saving" : "common.confirm")}
          </button>
        </div>
      </Modal>
    </>
  );
}
