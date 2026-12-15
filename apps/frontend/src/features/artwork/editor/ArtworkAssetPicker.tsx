import { useState } from "react";
import { ImagePlus, X, Upload } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ArtworkAsset } from "@shared/types";
import { Modal } from "@/shared/ui/dialog/Modal";
import { artworkUrl } from "../artwork.api";
import { ArtworkUpload } from "../ArtworkUpload";
export function ArtworkAssetPicker({
  kind,
  assets,
  selected,
  disabled,
  onChange,
}: {
  kind: "bannerAssetId" | "iconAssetId";
  assets: ArtworkAsset[];
  selected: string | null;
  disabled: boolean;
  onChange: (id: string | null) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [upload, setUpload] = useState(false);
  const [uploadBusy, setUploadBusy] = useState(false);
  const asset = assets.find((asset) => asset.id === selected);
  const visibleAssets = assets.filter((asset) =>
    asset.name.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-medium">{t(`appearance.${kind}`)}</h3>
      <div className="flex items-center gap-3 rounded-xl border border-border-subtle bg-background/40 p-3">
        <div
          className={`${kind === "iconAssetId" ? "size-14" : "h-14 w-24"} flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-primary/5`}
        >
          {selected ? (
            <img
              src={artworkUrl(selected)}
              alt=""
              className="size-full object-contain"
            />
          ) : (
            <ImagePlus size={23} className="text-text-secondary" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm">
            {asset?.name ?? t("appearance.artworkUi.inherited")}
          </p>
          {asset && (
            <p className="mt-1 text-xs text-text-secondary">
              {asset.width} × {asset.height}
            </p>
          )}
          <button
            type="button"
            disabled={disabled || uploadBusy}
            onClick={() => {
              setUpload(false);
              setOpen(true);
            }}
            className="mt-2 text-xs font-medium text-primary"
          >
            {t("appearance.artworkUi.chooseImage")}
          </button>
        </div>
        {selected && (
          <button
            type="button"
            disabled={disabled || uploadBusy}
            onClick={() => onChange(null)}
            aria-label={`${t("appearance.artworkUi.clear")}: ${t(`appearance.${kind}`)}`}
            className="rounded-lg p-2 text-text-secondary hover:bg-white/5"
          >
            <X size={16} />
          </button>
        )}
      </div>
      <Modal
        open={open}
        busy={uploadBusy}
        title={t(`appearance.${kind}`)}
        description={t("appearance.artworkUi.selectHint")}
        onClose={() => setOpen(false)}
      >
        <div className="mb-4 flex flex-wrap gap-3">
          <input
            aria-label={t("appearance.search")}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("appearance.search")}
            className="min-w-0 flex-1 rounded-xl border border-border-subtle bg-surface p-3 text-sm"
          />
          <button
            type="button"
            disabled={disabled || uploadBusy}
            onClick={() => setUpload(!upload)}
            className="inline-flex items-center gap-2 rounded-xl border border-border-subtle px-4 py-2 text-sm"
          >
            <Upload size={15} />
            {t("appearance.upload")}
          </button>
        </div>
        {upload && (
          <div className="mb-5">
            <ArtworkUpload
              onBusyChange={setUploadBusy}
              disabled={disabled || uploadBusy}
              onUploaded={(asset) => {
                if (asset) onChange(asset.id);
                setOpen(false);
              }}
            />
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          {visibleAssets.map((asset) => (
            <button
              type="button"
              disabled={disabled || uploadBusy}
              key={asset.id}
              aria-pressed={selected === asset.id}
              onClick={() => {
                onChange(asset.id);
                setOpen(false);
              }}
              className={`overflow-hidden rounded-xl border p-2 text-left ${selected === asset.id ? "border-primary bg-primary/10" : "border-border-subtle bg-surface"}`}
            >
              <img
                src={artworkUrl(asset.id)}
                alt=""
                loading="lazy"
                className="h-24 w-full rounded-lg object-contain"
              />
              <p
                className="mt-2 truncate text-xs font-medium"
                title={asset.name}
              >
                {asset.name}
              </p>
              <p className="mt-1 text-[10px] text-text-secondary">
                {asset.width} × {asset.height}
              </p>
            </button>
          ))}
        </div>
        {!visibleAssets.length && (
          <p className="p-5 text-center text-sm text-text-secondary">
            {t("appearance.artworkUi.noAssets")}
          </p>
        )}
      </Modal>
    </section>
  );
}
