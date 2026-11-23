import { useEffect, useRef, useState } from "react";
import { UploadCloud, ImagePlus, LoaderCircle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import type { ArtworkAsset } from "@shared/types";
import { api } from "@/shared/api/client";
export function ArtworkUpload({
  disabled,
  onUploaded,
  onBusyChange,
}: {
  disabled: boolean;
  onUploaded: (asset?: ArtworkAsset) => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    onBusyChange?.(busy);
    return () => onBusyChange?.(false);
  }, [busy, onBusyChange]);
  const [error, setError] = useState(false);
  const [over, setOver] = useState(false);
  useEffect(() => {
    if (!file) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  function select(files: File[]) {
    const selected = files[0];
    if (
      files.length !== 1 ||
      !selected ||
      !["image/png", "image/jpeg", "image/webp"].includes(selected.type) ||
      !selected.size ||
      selected.size > 5 * 1024 * 1024
    ) {
      setError(true);
      setFile(null);
      return;
    }
    setError(false);
    setFile(selected);
  }
  return (
    <section className="space-y-4">
      <div
        className={`rounded-2xl border-2 border-dashed p-6 text-center ${over ? "border-primary bg-primary/10" : "border-border-subtle bg-surface"}`}
        onDragOver={(event) => {
          event.preventDefault();
          if (!busy && !disabled) setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          if (!busy && !disabled) select(Array.from(event.dataTransfer.files));
        }}
      >
        <UploadCloud size={30} className="mx-auto mb-3 text-primary" />
        <h2 className="font-semibold">{t("appearance.upload")}</h2>
        <p className="mt-2 text-sm text-text-secondary">
          {t("appearance.uploadHint")}
        </p>
        <p className="mt-2 text-xs text-text-secondary">
          {t("appearance.artworkUi.uploadHint")}
        </p>
        <input
          ref={input}
          type="file"
          className="hidden"
          aria-label={t("appearance.upload")}
          accept="image/png,image/jpeg,image/webp"
          disabled={busy || disabled}
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = "";
            if (files.length) select(files);
          }}
        />
        <button
          type="button"
          disabled={busy || disabled}
          onClick={() => input.current?.click()}
          className="mt-4 inline-flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-4 py-2 text-sm font-semibold text-primary disabled:opacity-40"
        >
          <ImagePlus size={16} />
          {t("appearance.artworkUi.chooseImage")}
        </button>
      </div>
      {preview && (
        <div className="rounded-xl border border-border-subtle bg-surface p-3">
          <img
            src={preview}
            alt={file?.name ?? ""}
            className="mx-auto max-h-48 max-w-full rounded-lg object-contain"
          />
          <p className="mt-3 truncate text-center text-xs text-text-secondary">
            {file?.name}
          </p>
        </div>
      )}
      <button
        type="button"
        disabled={!file || busy || disabled}
        className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
        onClick={() => {
          if (!file || busy || disabled) return;
          setBusy(true);
          setError(false);
          void api
            .post<ArtworkAsset>("/admin/artwork/assets", file, {
              headers: {
                "Content-Type": file.type,
                "X-Artwork-Name": encodeURIComponent(file.name.slice(0, 100)),
              },
            })
            .then(async (response) => {
              setFile(null);
              await client.invalidateQueries({ queryKey: ["admin-artwork"] });
              onUploaded(response.data);
            })
            .catch(() => setError(true))
            .finally(() => setBusy(false));
        }}
      >
        {busy && <LoaderCircle size={15} className="animate-spin" />}
        {t("appearance.saveAsset")}
      </button>
      {error && (
        <p role="alert" className="text-sm text-rose-300">
          {t("appearance.uploadFailed")}
        </p>
      )}
    </section>
  );
}
