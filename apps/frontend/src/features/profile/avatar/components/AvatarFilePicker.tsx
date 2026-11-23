import { useRef, useState } from "react";
import { ImagePlus, UploadCloud, FileImage, Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Avatar } from "@/shared/ui/Avatar";

export function AvatarFilePicker({
  file,
  preview,
  avatar,
  username,
  busy,
  onSelect,
}: {
  file: File | null;
  preview: string | null;
  avatar?: string | null;
  username: string;
  busy: boolean;
  onSelect: (files: File[]) => void;
}) {
  const { t, i18n } = useTranslation();
  const tr = (key: string) => t(`profile.avatar.${key}`);
  const input = useRef<HTMLInputElement>(null);
  const depth = useRef(0);
  const [dragging, setDragging] = useState(false);
  const size = file
    ? new Intl.NumberFormat(i18n?.resolvedLanguage ?? "en", {
        maximumFractionDigits: 1,
      }).format(file.size / (file.size < 1024 * 1024 ? 1024 : 1024 * 1024))
    : "";
  return (
    <div className="grid items-stretch gap-5 sm:grid-cols-[176px_minmax(0,1fr)]">
      <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-border-subtle bg-background/50 p-5">
        <div className="relative rounded-3xl border border-primary/20 bg-primary/5 p-2 shadow-sm">
          {preview ? (
            <img
              src={preview}
              alt={tr("preview")}
              className="size-28 rounded-2xl object-cover sm:size-32"
            />
          ) : (
            <Avatar
              src={avatar}
              name={username}
              className="size-28 text-3xl sm:size-32"
            />
          )}
          <span
            aria-hidden="true"
            className="absolute -bottom-1 -right-1 rounded-xl border border-border-subtle bg-surface p-2 text-primary"
          >
            <ImagePlus size={17} />
          </span>
        </div>
        <span
          className={`text-center text-xs font-medium ${file ? "text-amber-300" : "text-text-secondary"}`}
        >
          {tr(file ? "pending" : "current")}
        </span>
      </div>
      <div
        data-testid="avatar-dropzone"
        aria-busy={busy}
        onDragEnter={(event) => {
          event.preventDefault();
          if (
            !busy &&
            Array.from(event.dataTransfer.types ?? []).includes("Files")
          ) {
            depth.current++;
            setDragging(true);
          }
        }}
        onDragLeave={(event) => {
          event.preventDefault();
          depth.current = Math.max(0, depth.current - 1);
          if (!depth.current) setDragging(false);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = busy ? "none" : "copy";
        }}
        onDrop={(event) => {
          event.preventDefault();
          depth.current = 0;
          setDragging(false);
          if (!busy) onSelect(Array.from(event.dataTransfer.files));
        }}
        className={`flex min-w-0 flex-col justify-center rounded-2xl border-2 border-dashed p-5 transition-colors sm:p-6 ${dragging && !busy ? "border-primary bg-primary/10" : "border-border-subtle bg-background/20"} ${busy ? "opacity-60" : "hover:border-primary/40"}`}
      >
        <div className="mb-4 flex size-11 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
          <UploadCloud size={22} aria-hidden="true" />
        </div>
        <p className="font-semibold text-text-primary">
          {tr(dragging ? "dropHere" : "dropTitle")}
        </p>
        <p className="mt-1 text-sm leading-6 text-text-secondary">
          {tr("dropDescription")}
        </p>
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          aria-label={tr("choose")}
          disabled={busy}
          className="hidden"
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = "";
            if (files.length) onSelect(files);
          }}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          className="mt-4 inline-flex items-center justify-center gap-2 self-start rounded-xl border border-primary/25 bg-primary/10 px-4 py-2.5 text-sm font-semibold text-primary transition hover:bg-primary/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ImagePlus size={17} aria-hidden="true" />
          {tr(file ? "chooseAnother" : "choose")}
        </button>
        {file ? (
          <div
            aria-live="polite"
            className="mt-4 flex min-w-0 items-center gap-3 rounded-xl border border-primary/20 bg-primary/5 p-3"
          >
            <FileImage
              size={19}
              aria-hidden="true"
              className="shrink-0 text-primary"
            />
            <div className="min-w-0 flex-1">
              <p title={file.name} className="truncate text-sm font-medium">
                {file.name}
              </p>
              <p className="mt-0.5 text-xs text-text-secondary">
                {size} {file.size < 1024 * 1024 ? "KiB" : "MiB"}
              </p>
            </div>
            <Check
              size={16}
              aria-hidden="true"
              className="shrink-0 text-primary"
            />
          </div>
        ) : (
          <p className="mt-4 text-xs text-text-secondary">
            PNG · JPEG · WebP · {tr("maxSize")}
          </p>
        )}
      </div>
    </div>
  );
}
