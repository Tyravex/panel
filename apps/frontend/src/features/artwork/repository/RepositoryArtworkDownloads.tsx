import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ArtworkLibrary } from "@shared/types";
import { api } from "@/shared/api/client";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";

export function pendingArtworkEggs(library: ArtworkLibrary) {
  return library.eggs.filter((egg) =>
    egg.artwork?.targetKeys.some(
      (key) =>
        !library.choices.some(
          (choice) =>
            choice.targetKind.endsWith("_SOURCE") && choice.targetKey === key,
        ),
    ),
  );
}

function ArtworkDownload({
  egg,
  canImport,
}: {
  egg: ArtworkLibrary["eggs"][number];
  canImport: boolean;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const load = useMutation({
    mutationFn: async () =>
      (
        await api.post<{ imported: number }>(
          `/admin/eggs/${encodeURIComponent(egg.id)}/artwork`,
        )
      ).data,
    onSuccess: async () => {
      await Promise.all(
        ["admin-artwork", "egg-artwork", "service-artwork"].map((key) =>
          client.invalidateQueries({ queryKey: [key] }),
        ),
      );
    },
  });
  return (
    <article className="space-y-3 rounded-2xl border border-primary/25 bg-surface p-5">
      <div>
        <h3 className="font-semibold">{egg.name}</h3>
        <p className="mt-1 text-xs text-text-secondary">
          {egg.repositoryName ?? egg.repositoryId} · {egg.version}
        </p>
      </div>
      <p className="text-sm text-amber-300">
        {t("appearance.artworkUi.downloadPending")}
      </p>
      {!egg.artwork?.canImport && (
        <p className="text-sm text-text-secondary">
          {t("appearance.eggArtworkNeedsSource")}
        </p>
      )}
      {canImport && (
        <button
          type="button"
          disabled={!egg.artwork?.canImport || load.isPending}
          onClick={() => load.mutate()}
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
        >
          <Download size={16} />
          {t(
            load.isPending
              ? "appearance.eggArtworkImporting"
              : "appearance.artworkUi.download",
          )}
        </button>
      )}
      {load.isError && (
        <p role="alert" className="break-words text-sm text-rose-400">
          {t(`appearance.errors.${getApiErrorMessage(load.error)}`, {
            defaultValue: t("appearance.artworkUi.downloadFailed"),
          })}
        </p>
      )}
      {load.isSuccess && (
        <p role="status" className="text-sm text-emerald-300">
          {t("appearance.artworkUi.downloaded")}
        </p>
      )}
    </article>
  );
}

export function RepositoryArtworkDownloads({
  eggs,
  canImport,
}: {
  eggs: ArtworkLibrary["eggs"];
  canImport: boolean;
}) {
  const { t } = useTranslation();
  if (!eggs.length) return null;
  return (
    <section
      className="space-y-3"
      aria-label={t("appearance.artworkUi.downloadPending")}
    >
      <h2 className="text-lg font-semibold">
        {t("appearance.artworkUi.downloadPending")}
      </h2>
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {eggs.map((egg) => (
          <ArtworkDownload key={egg.id} egg={egg} canImport={canImport} />
        ))}
      </div>
    </section>
  );
}
