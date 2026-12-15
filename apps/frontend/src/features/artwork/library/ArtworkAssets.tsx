import { useState } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Eye, Trash2 } from "lucide-react";
import type { ArtworkAsset, ArtworkLibrary } from "@shared/types";
import { api } from "@/shared/api/client";
import { ConfirmDialog } from "@/shared/ui/dialog/ConfirmDialog";
import { artworkUrl } from "../artwork.api";
import { targetDetails } from "../assignments/artworkTargets";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
export function ArtworkAssets({
  library,
  search,
  canEdit,
  onPreview,
}: {
  library: ArtworkLibrary;
  search: string;
  canEdit: boolean;
  onPreview: (asset: ArtworkAsset) => void;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [remove, setRemove] = useState<ArtworkAsset | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const assets = library.assets.filter((asset) =>
    asset.name.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <section className="space-y-4">
      <p className="text-sm text-text-secondary">
        {t("appearance.artworkUi.libraryHelp")}
      </p>
      {error && (
        <p role="alert" className="text-sm text-rose-300">
          {t(`appearance.errors.${error}`, {
            defaultValue: t("appearance.failed"),
          })}
        </p>
      )}
      {!assets.length && (
        <p className="rounded-2xl border border-dashed border-border-subtle p-8 text-center text-text-secondary">
          {t("appearance.artworkUi.noAssets")}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {assets.map((asset) => {
          const usage = library.choices.filter(
            (choice) =>
              choice.bannerAssetId === asset.id ||
              choice.iconAssetId === asset.id,
          );
          return (
            <article
              key={asset.id}
              className="overflow-hidden rounded-2xl border border-border-subtle bg-surface"
            >
              <button
                type="button"
                onClick={() => onPreview(asset)}
                aria-label={`${t("appearance.artworkUi.openPreview")}: ${asset.name}`}
                className="block h-40 w-full bg-background/50 p-3"
              >
                <img
                  src={artworkUrl(asset.id)}
                  alt={asset.name}
                  loading="lazy"
                  className="size-full object-contain"
                />
              </button>
              <div className="space-y-3 p-4">
                <h3 title={asset.name} className="truncate font-semibold">
                  {asset.name}
                </h3>
                <p className="text-xs text-text-secondary">
                  {asset.width} × {asset.height} ·{" "}
                  {t("appearance.artworkUi.usageCount", {
                    count: usage.length,
                  })}
                </p>
                {usage.length > 0 && (
                  <details className="text-xs">
                    <summary className="cursor-pointer text-primary">
                      {t("appearance.artworkUi.whereUsed")}
                    </summary>
                    <ul className="mt-2 space-y-2">
                      {usage.map((choice) => (
                        <li key={choice.id}>
                          {choice.name} · {targetDetails(choice, library).name}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                <div className="flex flex-wrap gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => onPreview(asset)}
                    className="inline-flex items-center gap-1 text-primary"
                  >
                    <Eye size={14} />
                    {t("appearance.artworkUi.openPreview")}
                  </button>
                  {canEdit && (
                    <>
                      <Link
                        to={`/admin/artwork/new?bannerAssetId=${encodeURIComponent(asset.id)}`}
                        className="text-text-secondary hover:text-primary"
                      >
                        {t("appearance.addChoice")}
                      </Link>
                      <button
                        type="button"
                        disabled={busy || usage.length > 0}
                        title={
                          usage.length
                            ? t("appearance.artworkUi.usedCannotDelete")
                            : undefined
                        }
                        onClick={() => setRemove(asset)}
                        className="ml-auto inline-flex items-center gap-1 text-rose-300 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Trash2 size={14} />
                        {t("appearance.artworkUi.remove")}
                      </button>
                    </>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
      <ConfirmDialog
        open={!!remove}
        busy={busy}
        destructive
        title={t("appearance.artworkUi.removeTitle")}
        description={t("appearance.artworkUi.removeHelp", {
          name: remove?.name ?? "",
        })}
        confirmLabel={t("appearance.artworkUi.remove")}
        onCancel={() => setRemove(null)}
        onConfirm={() => {
          if (!remove) return;
          setBusy(true);
          setError("");
          void api
            .delete(`/admin/artwork/assets/${encodeURIComponent(remove.id)}`)
            .then(async () => {
              setRemove(null);
              await client.invalidateQueries({ queryKey: ["admin-artwork"] });
            })
            .catch((reason) => {
              setRemove(null);
              setError(getApiErrorMessage(reason));
              void client.invalidateQueries({ queryKey: ["admin-artwork"] });
            })
            .finally(() => setBusy(false));
        }}
      />
    </section>
  );
}
