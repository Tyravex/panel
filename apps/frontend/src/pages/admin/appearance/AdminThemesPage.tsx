import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { api } from "@/shared/api/client";
import { useAuthStore } from "@/app/store/auth.store";
import { ThemePreview } from "@/features/themes/ThemePreview";
import { ThemeEditor } from "@/features/themes/ThemeEditor";
import type { PanelTheme } from "@/features/themes/theme";
export function AdminThemesPage() {
  const { t } = useTranslation();
  const client = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const canEdit = !!user?.permissions?.includes("settings:manage");
  const [editing, setEditing] = useState<{
    theme: PanelTheme;
    clone: boolean;
  } | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const defaultTheme = useQuery({
    queryKey: ["theme-default"],
    queryFn: async ({ signal }) =>
      (await api.get<PanelTheme>("/themes/default", { signal })).data,
  });
  const query = useQuery({
    queryKey: ["admin-themes", user?.id],
    queryFn: async ({ signal }) =>
      (await api.get<PanelTheme[]>("/admin/themes", { signal })).data,
  });
  const refresh = () => {
    setEditing(null);
    void client.invalidateQueries({ queryKey: ["admin-themes"] });
    void client.invalidateQueries({ queryKey: ["themes"] });
    void client.invalidateQueries({ queryKey: ["theme-default"] });
  };
  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
      <h1 className="text-3xl font-bold">{t("appearance.themes")}</h1>
      <p className="text-text-secondary">{t("appearance.adminDescription")}</p>
      {(query.isError || error) && (
        <p role="alert" className="text-status-danger">
          {t("appearance.failed")}
        </p>
      )}
      {query.isPending && <p role="status">{t("common.loading")}</p>}
      {editing ? (
        <ThemeEditor
          key={`${editing.theme.id}-${editing.clone}`}
          {...editing}
          canEdit={canEdit}
          onSaved={refresh}
          onCancel={() => setEditing(null)}
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {query.data?.map((theme) => (
            <article
              key={theme.id}
              className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-4"
            >
              <ThemePreview tokens={theme.tokens} />
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold">
                    {theme.name}
                    {defaultTheme.data?.id === theme.id && (
                      <span className="ml-2 text-xs text-primary">
                        {t("appearance.currentDefault")}
                      </span>
                    )}
                  </h2>
                  <p className="text-sm text-text-secondary">
                    {t(`appearance.sources.${theme.source}`)}
                  </p>
                </div>
                <span
                  className={`rounded-lg px-2 py-1 text-xs ${theme.isEnabled ? "bg-status-success/15 text-status-success" : "bg-status-warning/15 text-status-warning"}`}
                >
                  {t(
                    theme.isEnabled
                      ? "appearance.published"
                      : "appearance.hidden",
                  )}
                </span>
              </div>
              <p className="text-sm text-text-secondary">{theme.description}</p>
              <div className="flex flex-wrap gap-2 text-sm">
                <button
                  onClick={() => setEditing({ theme, clone: false })}
                  className="rounded-xl border border-border-subtle px-3 py-2"
                >
                  {t("appearance.edit")}
                </button>
                <button
                  disabled={!canEdit}
                  onClick={() => setEditing({ theme, clone: true })}
                  className="rounded-xl border border-border-subtle px-3 py-2"
                >
                  {t("appearance.copy")}
                </button>
                <button
                  disabled={!canEdit || !theme.isEnabled || busy}
                  onClick={() => {
                    setBusy(true);
                    setError(false);
                    void api
                      .post(
                        `/admin/themes/${encodeURIComponent(theme.id)}/default`,
                      )
                      .then(refresh)
                      .catch(() => setError(true))
                      .finally(() => setBusy(false));
                  }}
                  className="rounded-xl bg-primary/15 px-3 py-2 text-primary"
                >
                  {t("appearance.setDefault")}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
      <p className="text-sm text-text-secondary">
        {t("appearance.pluginHint")}
      </p>
    </div>
  );
}
