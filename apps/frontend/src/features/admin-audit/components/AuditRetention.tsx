import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AUDIT_RETENTION_DAYS, type AuditRetentionSettings } from "@shared/types";
import { ConfirmDialog } from "@/shared/ui/dialog/ConfirmDialog";
import { adminAuditApi } from "../api/adminAudit.api";

export function AuditRetention({ canManage }: { canManage: boolean }) {
  const { t } = useTranslation();
  const [data, setData] = useState<AuditRetentionSettings | null>(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [saved, setSaved] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    adminAuditApi
      .retention(controller.signal)
      .then((settings) => {
        if (!controller.signal.aborted) {
          setData(settings);
          setValue(String(settings.retentionDays ?? ""));
          setError(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [revision]);
  const save = async () => {
    if (!data) return;
    setBusy(true);
    setError(false);
    setSaved(false);
    try {
      const result = await adminAuditApi.saveRetention(
        value ? Number(value) : null,
        data.updatedAt,
      );
      setData(result);
      setConfirm(false);
      setSaved(true);
    } catch {
      setError(true);
      setConfirm(false);
    } finally {
      setBusy(false);
    }
  };
  return (
    <details className="rounded-2xl border border-border-subtle bg-surface p-5">
      <summary className="cursor-pointer font-medium">
        {t("adminAudit.retention.title")}
      </summary>
      <p className="my-4 max-w-3xl text-sm text-text-secondary">
        {t("adminAudit.retention.help")}
      </p>
      {error && (
        <div role="alert" className="mb-3 text-sm text-rose-400">
          {t("adminAudit.retention.error")}{" "}
          <button
            type="button"
            onClick={() => setRevision((current) => current + 1)}
            className="underline"
          >
            {t("common.refresh")}
          </button>
        </div>
      )}
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-2 text-sm">
          <span className="block">{t("adminAudit.retention.period")}</span>
          <select
            value={value}
            disabled={!canManage || !data || busy}
            onChange={(event) => {
              setValue(event.target.value);
              setSaved(false);
            }}
            className="rounded-xl border border-border-subtle bg-background px-4 py-2.5"
          >
            <option value="">{t("adminAudit.retention.forever")}</option>
            {AUDIT_RETENTION_DAYS.map((days) => (
              <option key={days} value={days}>
                {t("adminAudit.retention.days", { count: days })}
              </option>
            ))}
          </select>
        </label>
        {canManage && (
          <button
            type="button"
            disabled={
              !data || busy || value === String(data.retentionDays ?? "")
            }
            onClick={() => (value ? setConfirm(true) : void save())}
            className="rounded-xl border border-border-subtle px-4 py-2.5 text-sm disabled:opacity-40"
          >
            {t("common.save")}
          </button>
        )}
        {saved && (
          <span role="status" className="text-sm text-emerald-400">
            {t("adminAudit.retention.saved")}
          </span>
        )}
      </div>
      <ConfirmDialog
        open={confirm}
        title={t("adminAudit.retention.confirmTitle")}
        description={t("adminAudit.retention.confirmHelp", {
          count: Number(value),
        })}
        confirmLabel={t("adminAudit.retention.confirm")}
        destructive
        busy={busy}
        onCancel={() => setConfirm(false)}
        onConfirm={() => void save()}
      />
    </details>
  );
}
