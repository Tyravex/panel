import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Pencil } from "lucide-react";
import type { ServiceDescriptionResult, ServiceSummary } from "@shared/types";
import { useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { serviceDashboardApi } from "../dashboard/api/serviceDashboard.api";

export function ServiceDescriptionEditor({
  service,
  disabled = false,
  onSaved,
  onEditingChange,
  initiallyEditing = false,
  onCancel,
  onBusyChange,
}: {
  service: { id: string; description?: string | null; updatedAt: string };
  disabled?: boolean;
  onSaved: (result: ServiceDescriptionResult) => void | Promise<void>;
  onEditingChange?: (editing: boolean) => void;
  initiallyEditing?: boolean;
  onCancel?: () => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const { t } = useTranslation();
  const client = useQueryClient(),
    ownerId = useAuthStore((state) => state.user?.id);
  const [editing, setEditing] = useState(initiallyEditing),
    [draft, setDraft] = useState(service.description ?? ""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  const guard = useUnsavedChanges(
    editing && draft !== (service.description ?? ""),
  );
  useEffect(() => {
    onEditingChange?.(editing);
    return () => onEditingChange?.(false);
  }, [editing, onEditingChange]);
  useEffect(() => {
    onBusyChange?.(busy);
    return () => onBusyChange?.(false);
  }, [busy, onBusyChange]);
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || disabled) return;
    setBusy(true);
    setError(false);
    try {
      const result = await serviceDashboardApi.description(service.id, {
        description: draft,
        expectedUpdatedAt: service.updatedAt,
      });
      guard.markSaved();
      if (ownerId !== undefined)
        client.setQueriesData<ServiceSummary[]>(
          { queryKey: ["user-services", ownerId] },
          (rows) =>
            rows?.map((row) =>
              row.id === service.id
                ? {
                    ...row,
                    description: result.description,
                    updatedAt: result.updatedAt,
                  }
                : row,
            ),
        );
      setEditing(false);
      await onSaved(result);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section
      className={
        initiallyEditing
          ? "space-y-4"
          : "space-y-4 rounded-2xl border border-border-subtle bg-surface p-5 sm:p-6"
      }
    >
      {!initiallyEditing && (
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold">
              {t("services.description.title")}
            </h2>
            <p className="mt-1 text-sm text-text-secondary">
              {t("services.description.help")}
            </p>
          </div>
          {!editing && (
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                setDraft(service.description ?? "");
                setError(false);
                setEditing(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-4 py-2 text-sm font-semibold text-primary disabled:opacity-40"
            >
              <Pencil size={15} aria-hidden="true" />
              {t("services.description.edit")}
            </button>
          )}
        </header>
      )}
      {editing ? (
        <form onSubmit={(event) => void save(event)} className="space-y-3">
          <label className="block space-y-2 text-sm">
            <span>{t("services.description.label")}</span>
            <textarea
              maxLength={1000}
              rows={4}
              disabled={busy || disabled}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              className="w-full rounded-xl border border-border-subtle bg-background p-3"
            />
          </label>
          <p className="text-xs text-text-secondary">
            {t("services.description.length", {
              count: draft.length,
              limit: 1000,
            })}
          </p>
          {error && (
            <p role="alert" className="text-sm text-status-danger">
              {t("services.description.saveError")}
            </p>
          )}
          <div className="flex gap-3">
            <button
              type="submit"
              disabled={
                busy || disabled || draft === (service.description ?? "")
              }
              className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
            >
              {t(busy ? "common.saving" : "common.save")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                guard.requestAction(() =>
                  onCancel ? onCancel() : setEditing(false),
                )
              }
              className="rounded-xl border border-border-subtle px-4 py-2 text-sm"
            >
              {t("common.cancel")}
            </button>
          </div>
        </form>
      ) : (
        <p className="whitespace-pre-wrap break-words text-sm leading-6 text-text-secondary">
          {service.description || t("services.description.empty")}
        </p>
      )}
    </section>
  );
}
