import { useState } from "react";
import { Monitor, Smartphone, Play, Square } from "lucide-react";
import { resolveServiceProfileId } from "@/entities/service/model/profileIdentity";
import { serviceProfileIcons } from "@/entities/service/presentation/profileIcons";
import { useTranslation } from "react-i18next";
import type { ArtworkChoice } from "@shared/types";
import { artworkUrl } from "../artwork.api";
import { ArtworkBackdrop } from "./ArtworkBackdrop";
export function ArtworkLivePreview({
  name,
  category,
  categoryKey,
  eggKey,
  artwork,
}: {
  name: string;
  category?: string;
  categoryKey?: string;
  eggKey?: string;
  artwork?: Pick<ArtworkChoice, "bannerAssetId" | "iconAssetId"> | null;
}) {
  const { t } = useTranslation();
  const [mobile, setMobile] = useState(false);
  const FallbackIcon =
    serviceProfileIcons[resolveServiceProfileId(categoryKey, eggKey)];
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">{t("appearance.preview")}</h2>
        <div className="flex gap-1 rounded-xl border border-border-subtle p-1">
          {[false, true].map((value) => {
            const Icon = value ? Smartphone : Monitor;
            return (
              <button
                type="button"
                aria-pressed={mobile === value}
                key={String(value)}
                onClick={() => setMobile(value)}
                className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs ${mobile === value ? "bg-primary/15 text-primary" : "text-text-secondary"}`}
              >
                <Icon size={15} aria-hidden="true" />
                {t(
                  value
                    ? "appearance.artworkUi.mobile"
                    : "appearance.artworkUi.desktop",
                )}
              </button>
            );
          })}
        </div>
      </div>
      <div className={mobile ? "mx-auto max-w-[360px]" : ""}>
        <header className="relative overflow-hidden rounded-2xl border border-border-subtle bg-gradient-to-r from-primary/10 via-surface to-surface">
          <ArtworkBackdrop assetId={artwork?.bannerAssetId} />
          <div
            className={`relative flex gap-4 ${mobile ? "flex-col p-5" : "flex-wrap items-center justify-between p-5 sm:p-6"}`}
          >
            <div className="flex min-w-0 items-center gap-4">
              <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-primary/25 bg-primary/10 text-primary">
                {artwork?.iconAssetId ? (
                  <img
                    src={artworkUrl(artwork.iconAssetId)}
                    alt=""
                    className="size-full object-cover"
                  />
                ) : (
                  <FallbackIcon size={28} aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-primary">
                  {category || t("appearance.artworkUi.sampleCategory")}
                </p>
                <h3 className="mt-1 break-words text-2xl font-bold">
                  {name || t("appearance.artworkUi.sampleService")}
                </h3>
              </div>
            </div>
            <div className="space-y-3">
              <span className="inline-flex rounded-lg border border-emerald-400/25 bg-emerald-400/10 px-2 py-1 text-xs text-emerald-300">
                {t("appearance.previewConsole")}
              </span>
              <div aria-hidden="true" className="flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-300">
                  <Play size={13} />
                  {t("appearance.previewButton")}
                </span>
                <span className="inline-flex items-center gap-2 rounded-xl border border-border-subtle bg-surface px-3 py-2 text-xs">
                  <Square size={13} />
                  {t("appearance.artworkUi.stop")}
                </span>
              </div>
            </div>
          </div>
          <p className="relative border-t border-border-subtle/70 px-5 py-3 text-xs text-text-secondary">
            {t("appearance.artworkUi.previewOnly")}
          </p>
        </header>
      </div>
    </section>
  );
}
