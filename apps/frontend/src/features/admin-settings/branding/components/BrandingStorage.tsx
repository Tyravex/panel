import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { ConfirmDialog } from "@/shared/ui/dialog/ConfirmDialog";
import { formStyles } from "@/shared/ui/form/styles";
import { brandingSettingsApi } from "../api/brandingSettings.api";

export function BrandingStorage({ disabled }: { disabled: boolean }) {
  const { t, i18n } = useTranslation();
  const userId = useAuthStore((state) => state.user?.id);
  const sessionVersion = useAuthStore((state) => state.sessionVersion);
  const controller = useRef<AbortController | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{
    deletedCount: number;
    deletedBytes: number;
  } | null>(null);
  const [failed, setFailed] = useState(false);
  const tr = (key: string, values?: Record<string, unknown>) =>
    t(`adminSettings.branding.storage.${key}`, values);
  const size = (bytes: number) =>
    `${(bytes / 1048576).toLocaleString(i18n.language, { maximumFractionDigits: 2 })} MiB`;
  const query = useQuery({
    queryKey: ["admin-branding-storage", userId, sessionVersion],
    queryFn: ({ signal }) => brandingSettingsApi.storage(signal),
    retry: false,
  });
  useEffect(() => () => controller.current?.abort(), []);
  const cleanup = async () => {
    const state = useAuthStore.getState();
    if (
      disabled ||
      busy ||
      controller.current ||
      state.user?.id !== userId ||
      state.sessionVersion !== sessionVersion ||
      !state.user?.permissions?.includes("settings:manage")
    )
      return;
    const request = new AbortController();
    controller.current = request;
    setBusy(true);
    setFailed(false);
    setResult(null);
    try {
      const value = await brandingSettingsApi.cleanup(request.signal);
      const latest = useAuthStore.getState();
      if (
        !request.signal.aborted &&
        latest.user?.id === userId &&
        latest.sessionVersion === sessionVersion
      ) {
        setResult(value);
        setConfirming(false);
        await query.refetch();
      }
    } catch {
      if (!request.signal.aborted) setFailed(true);
    } finally {
      if (!request.signal.aborted) setBusy(false);
      controller.current = null;
    }
  };
  return (
    <div className="space-y-3">
      <p className="text-sm text-text-secondary">{tr("help")}</p>
      {query.isPending && <p role="status">{t("common.loading")}</p>}
      {(query.isError || failed) && (
        <p role="alert" className="text-sm text-status-danger">
          {tr("failed")}
        </p>
      )}
      {query.data && (
        <>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-text-secondary">{tr("used")}</dt>
              <dd>
                {size(query.data.usedBytes)} / {size(query.data.quotaBytes)}
              </dd>
            </div>
            <div>
              <dt className="text-text-secondary">{tr("assets")}</dt>
              <dd>{query.data.assetCount}</dd>
            </div>
            <div>
              <dt className="text-text-secondary">{tr("protected")}</dt>
              <dd>
                {query.data.referencedCount} ·{" "}
                {size(query.data.referencedBytes)}
              </dd>
            </div>
            <div>
              <dt className="text-text-secondary">{tr("reclaimable")}</dt>
              <dd>
                {query.data.reclaimableCount} ·{" "}
                {size(query.data.reclaimableBytes)}
              </dd>
            </div>
          </dl>
          <p className="text-xs text-text-secondary">
            {tr("grace", { hours: query.data.gracePeriodHours })}
          </p>
          <button
            type="button"
            className={formStyles.secondary}
            disabled={disabled || busy || !query.data.reclaimableCount}
            onClick={() => {
              setConfirming(true);
              setFailed(false);
            }}
          >
            {tr("cleanup")}
          </button>
        </>
      )}
      <button
        type="button"
        className={formStyles.secondary}
        disabled={query.isFetching || busy}
        onClick={() => void query.refetch()}
      >
        {t("common.refresh")}
      </button>
      {result && (
        <p role="status" className="text-sm text-status-success">
          {tr("completed", {
            count: result.deletedCount,
            size: size(result.deletedBytes),
          })}
        </p>
      )}
      <ConfirmDialog
        open={confirming}
        title={tr("cleanup")}
        description={tr("confirm", {
          count: query.data?.reclaimableCount ?? 0,
          size: size(query.data?.reclaimableBytes ?? 0),
        })}
        confirmLabel={tr("cleanup")}
        busy={busy}
        destructive
        onCancel={() => {
          setConfirming(false);
          setFailed(false);
        }}
        onConfirm={() => void cleanup()}
      />
    </div>
  );
}
