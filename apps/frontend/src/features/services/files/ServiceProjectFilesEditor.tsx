import { useScopedState } from "@/shared/lib/state/useScopedState";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { ConfirmDialog } from "@/shared/ui/dialog/ConfirmDialog";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
import { projectFilesApi, type ProjectFilesState } from "./projectFilesApi";

export const ServiceProjectFilesEditor = ({
  serviceId,
  administrative = false,
  disabled = false,
  onSaved,
  onEditingChange,
}: {
  serviceId: string;
  administrative?: boolean;
  disabled?: boolean;
  onSaved?: () => Promise<unknown> | void;
  onEditingChange?: (value: boolean) => void;
}) => {
  const { t } = useTranslation();
  const api = useMemo(() => projectFilesApi(administrative), [administrative]);
  const [state, setState] = useState<ProjectFilesState | null>(null);
  const [selected, setSelected] = useState<{ path: string; file: File }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [progress, setProgress] = useState("");
  const folder = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);
  const guard = useUnsavedChanges(selected.length > 0);
  useEffect(() => {
    folder.current?.setAttribute("webkitdirectory", "");
  }, []);
  const [loading, setLoading] = useScopedState([api, serviceId], true);
  useEffect(() => {
    let active = true;
    void api
      .get(serviceId)
      .then((result) => {
        if (active) setState(result);
      })
      .catch((reason) => {
        if (active) setError(getApiErrorMessage(reason));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      abort.current?.abort();
    };
  }, [api, serviceId, setLoading]);
  useEffect(() => {
    onEditingChange?.(busy || loading || selected.length > 0);
  }, [busy, loading, selected.length, onEditingChange]);
  useEffect(() => () => onEditingChange?.(false), [onEditingChange]);
  const locked = disabled || busy || loading || !state?.editable;
  const choose = (files: FileList | null) => {
    if (!files) return;
    setError("");
    const next = Array.from(files)
      .map((file) => ({
        file,
        path: file.webkitRelativePath
          ? file.webkitRelativePath.split("/").slice(1).join("/")
          : file.name,
      }))
      .filter(
        ({ path }) =>
          !path
            .split("/")
            .some((part) =>
              [".git", "node_modules", ".venv"].includes(part.toLowerCase()),
            ),
      );
    if (
      next.length > 512 ||
      next.some(({ file }) => file.size > 8 * 1024 * 1024) ||
      next.reduce((sum, { file }) => sum + file.size, 0) > 32 * 1024 * 1024
    ) {
      setError(t("services.sources.filesLimits"));
      return;
    }
    guard.requestAction(() => setSelected(next));
  };
  const upload = async () => {
    if (locked || !state || !selected.length) return;
    setBusy(true);
    setError("");
    abort.current = new AbortController();
    let fresh = state;
    let completed = 0;
    try {
      for (const entry of selected) {
        setProgress(`${completed + 1} / ${selected.length}`);
        fresh = await api.upload(
          serviceId,
          entry.path,
          entry.file,
          fresh.updatedAt,
          abort.current.signal,
        );
        setState(fresh);
        completed++;
      }
      setSelected([]);
      guard.markSaved();
    } catch (reason) {
      setSelected((current) => current.slice(completed));
      setError(getApiErrorMessage(reason));
    } finally {
      setProgress("");
      setBusy(false);
      try {
        await onSaved?.();
      } catch (reason) {
        setError(getApiErrorMessage(reason));
      }
    }
  };
  const remove = async () => {
    if (!pendingDelete || locked || !state) return;
    setBusy(true);
    setError("");
    try {
      setState(await api.remove(serviceId, pendingDelete, state.updatedAt));
      setPendingDelete(null);
      await onSaved?.();
    } catch (reason) {
      setPendingDelete(null);
      setError(getApiErrorMessage(reason));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-6">
      <h2 className="text-xl font-semibold">
        {t("services.sources.filesTitle")}
      </h2>
      <p className="text-sm text-text-secondary">
        {t("services.sources.filesHelp")}
      </p>
      <p className="text-sm text-text-secondary">
        {t("services.sources.installEmpty")}
      </p>
      {error && <p role="alert">{error}</p>}
      {loading && <p role="status">{t("common.loading")}</p>}
      {state && !state.editable && <p>{t("services.sources.filesLocked")}</p>}
      <fieldset disabled={locked} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-2">
            <span>{t("services.sources.chooseFiles")}</span>
            <input
              type="file"
              multiple
              onChange={(event) => choose(event.target.files)}
            />
          </label>
          <label className="space-y-2">
            <span>{t("services.sources.chooseFolder")}</span>
            <input
              ref={folder}
              type="file"
              multiple
              onChange={(event) => choose(event.target.files)}
            />
          </label>
        </div>
        <p className="text-sm text-text-secondary">
          {t("services.sources.filesLimits")}
        </p>
        {!!selected.length && (
          <p role="status">
            {t("services.sources.selected", { count: selected.length })}
          </p>
        )}
        {progress && <p role="status">{progress}</p>}
        <div className="flex gap-3">
          <button
            type="button"
            className="rounded-xl bg-primary px-4 py-2 text-white disabled:opacity-40"
            disabled={!selected.length}
            onClick={() => void upload()}
          >
            {t("services.sources.upload")}
          </button>
          <button
            type="button"
            className="rounded-xl border border-border-subtle px-4 py-2 disabled:opacity-40"
            disabled={!selected.length}
            onClick={() => setSelected([])}
          >
            {t("common.cancel")}
          </button>
        </div>
      </fieldset>
      {state?.files.length ? (
        <ul className="max-h-80 space-y-2 overflow-y-auto">
          {state.files.map((file) => (
            <li
              key={file.path}
              className="flex items-center justify-between gap-3 rounded-lg border border-border-subtle p-3"
            >
              <span className="break-all font-mono text-sm">
                {file.path}{" "}
                <span className="text-text-secondary">({file.size} B)</span>
              </span>
              <button
                type="button"
                disabled={locked || !!selected.length}
                className="text-rose-300 disabled:opacity-40"
                onClick={() => setPendingDelete(file.path)}
              >
                {t("services.sources.remove")}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        !loading && <p>{t("services.sources.empty")}</p>
      )}
      {!!state?.blockers.length && (
        <p className="text-sm font-medium text-amber-300">
          {t("services.sources.startRequirements")}
        </p>
      )}
      {!!state?.blockers.length && (
        <ul className="space-y-1 text-sm text-amber-300">
          {state.blockers.map((code) => (
            <li key={code}>
              {t(`adminServices.installationBlockers.${code}`)}
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={!!pendingDelete}
        title={t("services.sources.remove")}
        description={t("services.sources.confirmRemove", {
          path: pendingDelete,
        })}
        confirmLabel={t("common.confirm")}
        busy={busy}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => void remove()}
      />
    </section>
  );
};
