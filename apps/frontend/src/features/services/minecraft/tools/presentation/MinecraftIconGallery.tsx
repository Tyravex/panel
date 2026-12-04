import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useServiceArtwork } from "@/features/artwork/hooks/useServiceArtwork";
import {
  serviceArtworkAssetPath,
  serviceArtworkAssetUrl,
} from "@/features/artwork/artwork.api";
import { api } from "@/shared/api/client";

export function MinecraftIconGallery({
  id,
  admin,
  disabled,
  onSelect,
}: {
  id: string;
  admin: boolean;
  disabled: boolean;
  onSelect: (file: File) => Promise<void>;
}) {
  const { t } = useTranslation();
  const query = useServiceArtwork(id, admin);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const seenAssets = new Set<string>();
  const icons = (query.data?.choices ?? []).filter((choice) => {
    if (
      !choice.isEnabled ||
      !choice.iconAssetId ||
      seenAssets.has(choice.iconAssetId)
    )
      return false;
    seenAssets.add(choice.iconAssetId);
    return true;
  });
  const select = async (assetId: string) => {
    if (disabled || pending) return;
    const request = new AbortController();
    controller.current = request;
    setPending(true);
    setError(false);
    try {
      const response = await api.get<Blob>(
        serviceArtworkAssetPath(id, assetId, admin),
        { responseType: "blob", signal: request.signal, timeout: 15000 },
      );
      if (request.signal.aborted) return;
      await onSelect(
        new File([response.data], "server-icon.webp", {
          type: response.data.type || "image/webp",
        }),
      );
    } catch {
      if (!request.signal.aborted) setError(true);
    } finally {
      if (!request.signal.aborted) setPending(false);
    }
  };
  return (
    <section
      className="space-y-3"
      aria-label={t("services.minecraftTools.iconLibrary")}
    >
      <div>
        <h4 className="font-semibold">
          {t("services.minecraftTools.iconLibrary")}
        </h4>
        <p className="mt-1 text-sm text-text-secondary">
          {t("services.minecraftTools.iconLibraryHelp")}
        </p>
      </div>
      {query.isPending && <p role="status">{t("common.loading")}</p>}
      {(query.isError || error) && (
        <p role="alert" className="text-sm text-rose-300">
          {t("services.minecraftTools.iconLibraryError")}
        </p>
      )}
      {query.isSuccess && !icons.length && (
        <p className="text-sm text-text-secondary">
          {t("services.minecraftTools.iconLibraryEmpty")}
        </p>
      )}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-3">
        {icons.map((choice) => (
          <button
            key={choice.id}
            type="button"
            disabled={disabled || pending}
            onClick={() => void select(choice.iconAssetId!)}
            aria-label={t("services.minecraftTools.previewLibraryIcon", {
              name: choice.name,
            })}
            className="flex min-w-0 flex-col items-center gap-2 rounded-xl border border-border-subtle bg-background/50 p-3 text-center transition hover:border-primary focus-visible:outline focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-40"
          >
            <img
              src={serviceArtworkAssetUrl(id, choice.iconAssetId!, admin)}
              alt=""
              loading="lazy"
              className="size-16 object-contain [image-rendering:pixelated]"
            />
            <span className="text-xs leading-5">{choice.name}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
