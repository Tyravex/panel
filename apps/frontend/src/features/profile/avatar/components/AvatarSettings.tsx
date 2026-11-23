import { useEffect, useState } from "react";
import { CheckCircle2, LoaderCircle, Save, Trash2, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/app/store/auth.store";
import { useUser } from "@/shared/store/user";
import { AvatarFilePicker } from "./AvatarFilePicker";
import { useUnsavedChanges } from "@/shared/lib/useUnsavedChanges";
import { uploadAvatar, removeAvatar } from "../api/avatar.api";
export function AvatarSettings() {
  const { t } = useTranslation(),
    tr = (key: string) => t(`profile.avatar.${key}`);
  const user = useAuthStore((s) => s.user),
    version = useAuthStore((s) => s.sessionVersion);
  const [file, setFile] = useState<File | null>(null),
    [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(false);
  const guard = useUnsavedChanges(!!file);
  const select = (files: File[]) => {
    setSaved(false);
    setError("");
    const selected = files[0];
    if (
      files.length !== 1 ||
      !selected ||
      !["image/png", "image/jpeg", "image/webp"].includes(selected.type) ||
      selected.size > 5 * 1024 * 1024 ||
      selected.size === 0
    ) {
      setError(tr("invalid"));
      setFile(null);
      return;
    }
    setFile(selected);
  };
  useEffect(() => {
    if (!file) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const apply = async (remove = false) => {
    if (!user || busy || (!file && !remove)) return;
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      const result = await (remove ? removeAvatar() : uploadAvatar(file!));
      const current = useAuthStore.getState();
      if (
        current.user?.id !== user.id ||
        current.sessionVersion !== version ||
        result.id !== user.id
      )
        return;
      const next = { ...current.user, avatar: result.avatar };
      current.setUser(next);
      useUser.getState().setUser(next);
      setFile(null);
      guard.markSaved();
      setSaved(true);
    } catch {
      setError(tr("error"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-5 sm:p-7">
      <h2 className="text-xl font-semibold">{tr("title")}</h2>
      <p className="max-w-2xl text-sm leading-6 text-text-secondary">
        {tr("description")}
      </p>
      <AvatarFilePicker
        file={file}
        preview={preview}
        avatar={user?.avatar}
        username={user?.username ?? "U"}
        busy={busy}
        onSelect={select}
      />
      <div className="flex flex-col gap-3 border-t border-border-subtle pt-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            disabled={busy || !file}
            onClick={() => void apply()}
          >
            {busy ? (
              <LoaderCircle
                size={16}
                className="animate-spin"
                aria-hidden="true"
              />
            ) : (
              <Save size={16} aria-hidden="true" />
            )}
            {tr(busy ? "saving" : "save")}
          </button>
          {file && (
            <button
              type="button"
              className="inline-flex items-center gap-2 rounded-xl border border-border-subtle px-4 py-2.5 text-sm text-text-secondary transition hover:bg-white/5 disabled:opacity-40"
              disabled={busy}
              onClick={() => {
                setFile(null);
                setError("");
                setSaved(false);
              }}
            >
              <X size={16} aria-hidden="true" />
              {tr("cancel")}
            </button>
          )}
        </div>
        <button
          type="button"
          className="inline-flex items-center justify-center gap-2 self-start rounded-xl px-3 py-2.5 text-sm text-rose-300 transition hover:bg-rose-400/10 disabled:cursor-not-allowed disabled:opacity-40"
          disabled={busy || !user?.avatar}
          onClick={() => void apply(true)}
        >
          <Trash2 size={16} aria-hidden="true" />
          {tr("remove")}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-rose-400">
          {error}
        </p>
      )}
      {saved && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/5 p-3 text-sm text-emerald-300"
        >
          <CheckCircle2 size={16} aria-hidden="true" />
          {tr("saved")}
        </p>
      )}
    </section>
  );
}
