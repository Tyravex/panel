import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { PanelBrandingHistoryEntry } from "@shared/types";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { brandingAssetUrl } from "@/shared/branding/branding.api";
import { Modal } from "@/shared/ui/dialog/Modal";
import { formStyles } from "@/shared/ui/form/styles";
import type { useBrandingSettings } from "../hooks/useBrandingSettings";
import { brandingSettingsApi } from "../api/brandingSettings.api";
import { BrandingPreview } from "./BrandingPreview";

export function BrandingHistory({
  form,
  canManage,
}: {
  form: ReturnType<typeof useBrandingSettings>;
  canManage: boolean;
}) {
  const { t, i18n } = useTranslation();
  const userId = useAuthStore((state) => state.user?.id);
  const sessionVersion = useAuthStore((state) => state.sessionVersion);
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined]);
  const [selected, setSelected] = useState<PanelBrandingHistoryEntry | null>(
    null,
  );
  const cursor = cursors[cursors.length - 1];
  const tr = (key: string) => t(`adminSettings.branding.history.${key}`);
  const query = useQuery({
    queryKey: [
      "admin-branding-history",
      userId,
      sessionVersion,
      form.baseline?.updatedAt,
      cursor,
    ],
    queryFn: ({ signal }) => brandingSettingsApi.history(cursor, signal),
    retry: false,
  });
  const preview = selected?.branding;
  return (
    <div className="space-y-3">
      <p className="text-sm text-text-secondary">{tr("help")}</p>
      {form.dirty && (
        <p className="text-sm text-status-warning">{tr("dirty")}</p>
      )}
      {query.isPending && <p role="status">{t("common.loading")}</p>}
      {query.isError && (
        <p role="alert" className="text-sm text-status-danger">
          {tr("loadFailed")}
        </p>
      )}
      <button
        type="button"
        className={formStyles.secondary}
        disabled={query.isFetching}
        onClick={() => void query.refetch()}
      >
        {t("common.refresh")}
      </button>
      {query.data?.items.length === 0 && (
        <p className="text-sm text-text-secondary">{tr("empty")}</p>
      )}
      <ol className="space-y-2">
        {query.data?.items.map((entry) => (
          <li
            key={entry.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-background/40 p-3"
          >
            <div className="min-w-0 text-sm">
              <p className="break-words font-medium">
                {entry.branding.panelName}
              </p>
              <p className="text-xs text-text-secondary">
                {new Date(entry.createdAt).toLocaleString(i18n.language)} ·{" "}
                {tr(`reason.${entry.reason}`)}
                {entry.actorId !== null ? ` · #${entry.actorId}` : ""}
              </p>
              {entry.isCurrent && (
                <p className="text-xs text-status-success">{tr("current")}</p>
              )}
            </div>
            <button
              type="button"
              className={formStyles.secondary}
              onClick={() => setSelected(entry)}
            >
              {tr("preview")}
            </button>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={formStyles.secondary}
          disabled={query.isFetching || cursors.length === 1}
          onClick={() => setCursors((value) => value.slice(0, -1))}
        >
          {t("common.previous")}
        </button>
        <button
          type="button"
          className={formStyles.secondary}
          disabled={query.isFetching || !query.data?.nextCursor}
          onClick={() => {
            const next = query.data?.nextCursor;
            if (next) setCursors((value) => [...value, next]);
          }}
        >
          {t("common.next")}
        </button>
      </div>
      <Modal
        open={!!preview}
        title={tr("preview")}
        description={tr("restoreHelp")}
        busy={form.busy}
        onClose={() => setSelected(null)}
      >
        {preview && (
          <div className="space-y-4">
            <BrandingPreview
              name={preview.panelName}
              shortName={preview.shortName ?? ""}
              logo={brandingAssetUrl(preview.logoUrl)}
              icon={brandingAssetUrl(preview.iconUrl)}
              background={brandingAssetUrl(preview.loginBackgroundUrl)}
              dim={preview.loginBackgroundDim}
              footerLinks={preview.footerLinks}
            />
            <p className="text-sm text-text-secondary">{tr("confirmation")}</p>
            {form.error && (
              <p role="alert" className="text-sm text-status-danger">
                {t(`adminSettings.branding.${form.error}`)}
              </p>
            )}
            {form.dirty && (
              <p className="text-sm text-status-warning">{tr("dirty")}</p>
            )}
            <button
              type="button"
              className={formStyles.primary}
              disabled={
                !canManage || form.busy || form.dirty || selected?.isCurrent
              }
              onClick={() => {
                if (selected)
                  void form.restoreRevision(selected.id).then((restored) => {
                    if (restored) setSelected(null);
                  });
              }}
            >
              {tr("restore")}
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
}
