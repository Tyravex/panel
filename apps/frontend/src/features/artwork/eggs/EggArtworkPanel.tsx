import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { api } from "@/shared/api/client";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
import { ArtworkPreview } from "../ArtworkPreview";
import type { ArtworkChoice } from "@shared/types";
export function EggArtworkPanel({ eggId }: { eggId: string }) {
  const { t } = useTranslation(),
    tr = (key: string) => t(`appearance.${key}`);
  const user = useAuthStore((state) => state.user),
    session = useAuthStore((state) => state.sessionVersion);
  const client = useQueryClient();
  const canImport = !!user?.permissions.some((p) =>
    ["egg:manage", "settings:manage"].includes(p),
  );
  const canManage = !!user?.permissions.includes("settings:read");
  const query = useQuery({
    queryKey: ["egg-artwork", eggId, user?.id, session],
    queryFn: async ({ signal }) =>
      (
        await api.get<{
          declared: boolean;
          canImport: boolean;
          choices: ArtworkChoice[];
        }>(`/admin/eggs/${encodeURIComponent(eggId)}/artwork`, { signal })
      ).data,
    enabled: !!user,
    retry: false,
  });
  const load = useMutation({
    mutationFn: () =>
      api.post(`/admin/eggs/${encodeURIComponent(eggId)}/artwork`),
    onSuccess: async () => {
      await Promise.all([
        query.refetch(),
        client.invalidateQueries({ queryKey: ["service-artwork"] }),
        client.invalidateQueries({ queryKey: ["admin-artwork"] }),
      ]);
    },
  });
  return (
    <section className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-5">
      <h2 className="text-xl font-semibold">{tr("eggArtworkTitle")}</h2>
      <p className="text-sm text-text-secondary">
        {tr("eggArtworkDescription")}
      </p>
      {query.isPending && <p role="status">{t("common.loading")}</p>}
      {query.isError && (
        <p role="alert" className="text-rose-400">
          {tr("failed")}
        </p>
      )}
      {query.data && (
        <>
          {!query.data.declared && (
            <p className="text-sm text-text-secondary">
              {tr("eggArtworkNoManifest")}
            </p>
          )}
          {query.data.declared && !query.data.canImport && (
            <p className="text-sm text-amber-300">
              {tr("eggArtworkNeedsSource")}
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {query.data.choices.map((choice) => (
              <article
                key={choice.id}
                className="space-y-2 rounded-xl border border-border-subtle p-2"
              >
                <ArtworkPreview {...choice} />
                <p className="text-xs text-text-secondary">
                  {t(`appearance.targets.${choice.targetKind}`)} ·{" "}
                  {choice.isDefault ? tr("isDefault") : tr("variant")}
                </p>
              </article>
            ))}
          </div>
          <div className="flex flex-wrap gap-3">
            {query.data.declared && (
              <button
                disabled={!canImport || !query.data.canImport || load.isPending}
                onClick={() => load.mutate()}
                className="rounded-xl border border-primary/30 bg-primary/10 px-4 py-2 text-sm text-primary disabled:opacity-40"
              >
                {tr(
                  load.isPending ? "eggArtworkImporting" : "eggArtworkImport",
                )}
              </button>
            )}
            {canManage && (
              <Link
                className="rounded-xl border border-border-subtle px-4 py-2 text-sm text-primary"
                to={`/admin/artwork?eggId=${encodeURIComponent(eggId)}`}
              >
                {tr("eggArtworkManage")}
              </Link>
            )}
          </div>
        </>
      )}
      {load.isError && (
        <p role="alert" className="text-sm text-rose-400">
          {t(`appearance.errors.${getApiErrorMessage(load.error)}`, {
            defaultValue: tr("failed"),
          })}
        </p>
      )}
      {load.isSuccess && (
        <p role="status" className="text-sm text-emerald-400">
          {tr("saved")}
        </p>
      )}
    </section>
  );
}
