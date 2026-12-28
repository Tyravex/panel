import { formStyles } from "@/shared/ui/form/styles";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAvailableThemes } from "./useAvailableThemes";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { api } from "@/shared/api/client";
import type { AvailableThemes } from "./theme";
import { ThemePreview } from "./ThemePreview";
export function ThemeSelector() {
  const { t } = useTranslation();
  const userId = useAuthStore((s) => s.user?.id);
  const session = useAuthStore((s) => s.sessionVersion);
  const client = useQueryClient();
  const key = ["themes", userId, session];
  const query = useAvailableThemes();
  const save = useMutation({
    mutationFn: async (themeId: string | null) =>
      (await api.patch<AvailableThemes>("/themes/selection", { themeId })).data,
    onSuccess: (data) => {
      if (
        useAuthStore.getState().user?.id === userId &&
        useAuthStore.getState().sessionVersion === session
      )
        client.setQueryData(key, data);
    },
  });
  return (
    <section className={formStyles.section}>
      <h2 className="text-base font-semibold">{t("appearance.themes")}</h2>
      <p className="text-sm text-text-secondary">
        {t("appearance.chooseDescription")}
      </p>
      {(query.isError || save.isError) && (
        <p role="alert" className="text-status-danger">
          {t("appearance.failed")}
        </p>
      )}
      {query.isPending && <p role="status">{t("common.loading")}</p>}
      <button
        disabled={save.isPending || !query.data}
        onClick={() => save.mutate(null)}
        className="rounded-xl border border-border-subtle px-4 py-2 text-sm"
      >
        {t("appearance.useDefault")}{" "}
        {query.data?.selectedThemeId === null ? "✓" : ""}
      </button>
      <div className="grid gap-4 sm:grid-cols-2">
        {query.data?.themes.map((theme) => (
          <button
            key={theme.id}
            disabled={save.isPending}
            onClick={() => save.mutate(theme.id)}
            aria-pressed={query.data.selectedThemeId === theme.id}
            className={`space-y-2 rounded-2xl border p-3 text-left ${query.data.selectedThemeId === theme.id ? "border-primary" : "border-border-subtle"}`}
          >
            <ThemePreview tokens={theme.tokens} />
            <span className="block font-semibold">{theme.name}</span>
          </button>
        ))}
      </div>
      {save.isSuccess && (
        <p role="status" className="text-status-success">
          {t("appearance.saved")}
        </p>
      )}
    </section>
  );
}
