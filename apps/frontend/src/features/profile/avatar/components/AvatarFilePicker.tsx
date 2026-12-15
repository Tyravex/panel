import { useRef, useState } from "react";
import { ImagePlus, UploadCloud } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Avatar } from "@/shared/ui/avatar/Avatar";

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
      }).format(file.size / 1024)
    : "";
  return (
    <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
      <div className="flex shrink-0 flex-col items-center gap-2">
        {preview ? (
          <img
            src={preview}
            alt={tr("preview")}
            className="size-20 rounded-2xl object-cover"
          />
        ) : (
          <Avatar src={avatar} name={username} className="size-20 text-2xl" />
        )}
        <span
          className={`text-xs ${file ? "text-status-warning" : "text-text-secondary"}`}
        >
          {tr(file ? "pending" : "current")}
        </span>
      </div>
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
        data-testid="avatar-dropzone"
        type="button"
        disabled={busy}
        aria-busy={busy}
        onClick={() => input.current?.click()}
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
        className={`flex min-h-24 w-full min-w-0 items-center gap-3 rounded-xl border border-dashed px-4 py-3 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-40 sm:max-w-2xl ${dragging ? "border-primary bg-primary/10" : "border-border-subtle bg-background/30 hover:border-primary/50"}`}
      >
        <span className="rounded-xl bg-primary/10 p-2.5 text-primary">
          {dragging ? (
            <UploadCloud size={20} aria-hidden="true" />
          ) : (
            <ImagePlus size={20} aria-hidden="true" />
          )}
        </span>
        <span className="min-w-0 space-y-1">
          <span className="block text-sm font-semibold">
            {tr(dragging ? "dropHere" : file ? "chooseAnother" : "choose")}
          </span>
          <span className="block text-xs leading-5 text-text-secondary">
            {tr("dropDescription")}
          </span>
          {file ? (
            <span className="block break-all text-xs text-text-secondary">
              <span className="block">{file.name}</span>
              <span>{size} KiB</span>
            </span>
          ) : (
            <span className="block text-xs text-text-secondary">
              PNG · JPEG · WebP · {tr("maxSize")}
            </span>
          )}
        </span>
      </button>
    </div>
  );
}
