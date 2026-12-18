import {
  Archive,
  Bell,
  CheckCircle2,
  Clock3,
  LoaderCircle,
  Mail,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import type { SystemTaskSummary } from "@shared/types";
import type { SystemOperationAction } from "../hooks/useSystemOperationActions";

export function OperationHistoryItem({
  item,
  permissions,
  busy,
  onAction,
}: {
  item: SystemTaskSummary;
  permissions: readonly string[];
  busy: boolean;
  onAction(action: SystemOperationAction): void;
}) {
  const { t, i18n } = useTranslation(),
    label = (key: string) => t(`adminSettings.workspace.operations.${key}`);
  const color =
    item.status === "FAILED"
      ? "text-status-danger"
      : item.status === "SUCCEEDED"
        ? "text-status-success"
        : "text-status-warning";
  const StatusIcon =
    item.status === "FAILED"
      ? XCircle
      : item.status === "SUCCEEDED"
        ? CheckCircle2
        : item.status === "RUNNING"
          ? LoaderCircle
          : Clock3;
  const KindIcon =
    item.kind === "PANEL_BACKUP"
      ? Archive
      : item.kind === "BACKUP_VERIFY"
        ? ShieldCheck
        : item.kind === "SYSTEM_ALERT"
          ? Bell
          : Mail;
  const date = (value: string | null) =>
    value && Number.isFinite(Date.parse(value))
      ? new Date(value).toLocaleString(i18n.language)
      : "—";
  const availableBackup =
    item.kind === "PANEL_BACKUP" &&
    item.status === "SUCCEEDED" &&
    !item.result?.deleted;
  return (
    <li className="rounded-xl border border-border-subtle bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="rounded-lg bg-primary/10 p-2 text-primary">
            <KindIcon size={16} />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold">
              {t(`adminSettings.workspace.operations.kind.${item.kind}`, {
                defaultValue: label("operation"),
              })}
            </h3>
            <p className="mt-0.5 text-xs text-text-secondary">
              {date(item.createdAt)}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {item.source && (
            <span className="rounded-lg border border-border-subtle px-2 py-0.5 text-xs text-text-secondary">
              {t(`adminSettings.operations.${item.source}`)}
            </span>
          )}
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg border border-current/20 px-2 py-0.5 text-xs ${color}`}
          >
            <StatusIcon
              size={13}
              className={item.status === "RUNNING" ? "animate-spin" : undefined}
            />
            {t(`adminSettings.operations.status${item.status}`)}
          </span>
        </div>
      </div>
      {item.errorCode && (
        <p className="mt-3 text-xs text-status-danger">
          {t(`adminSettings.operations.errors.${item.errorCode}`, {
            defaultValue: t("adminSettings.operations.error"),
          })}
        </p>
      )}
      {item.result?.deleted && (
        <p className="mt-3 text-xs text-text-secondary">
          {t("adminSettings.operations.removedByRetention")}
        </p>
      )}
      {item.kind === "NOTIFICATION_EMAIL" &&
        item.status === "SUCCEEDED" &&
        item.result?.delivered === false && (
          <p className="mt-3 text-xs text-text-secondary">
            {label("deliverySkipped")}
          </p>
        )}
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <details className="min-w-0 flex-1 text-xs">
          <summary className="cursor-pointer text-text-secondary">
            {label("details")}
          </summary>
          <dl className="mt-2 grid gap-2 rounded-lg border border-border-subtle bg-background p-3 sm:grid-cols-2">
            <div className="min-w-0">
              <dt className="text-text-secondary">{label("id")}</dt>
              <dd className="mt-1 break-all font-mono">{item.id}</dd>
            </div>
            <div>
              <dt className="text-text-secondary">{label("finishedAt")}</dt>
              <dd className="mt-1">{date(item.finishedAt)}</dd>
            </div>
            {item.result?.bytes != null && (
              <div>
                <dt className="text-text-secondary">{label("size")}</dt>
                <dd className="mt-1">
                  {new Intl.NumberFormat(i18n.language, {
                    maximumFractionDigits: 2,
                  }).format(item.result.bytes / 1048576)}{" "}
                  MiB
                </dd>
              </div>
            )}
            {item.result?.verified !== undefined && (
              <div>
                <dt className="text-text-secondary">{label("verification")}</dt>
                <dd className="mt-1">
                  {label(item.result.verified ? "confirmed" : "notConfirmed")}
                </dd>
              </div>
            )}
            {item.result?.delivered !== undefined && (
              <div>
                <dt className="text-text-secondary">{label("delivery")}</dt>
                <dd className="mt-1">
                  {label(item.result.delivered ? "confirmed" : "notConfirmed")}
                </dd>
              </div>
            )}
            {item.result?.sha256 && (
              <div className="min-w-0 sm:col-span-2">
                <dt className="text-text-secondary">SHA-256</dt>
                <dd className="mt-1 break-all font-mono">
                  {item.result.sha256}
                </dd>
              </div>
            )}
          </dl>
        </details>
        {availableBackup && (
          <div className="flex flex-wrap gap-2">
            {permissions.includes("backup:restore") && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onAction({ type: "verify", id: item.id })}
                className="rounded-lg border border-border-subtle px-3 py-1.5 text-xs text-primary disabled:opacity-40"
              >
                {t("adminSettings.operations.verify")}
              </button>
            )}
            {permissions.includes("backup:download") && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onAction({ type: "download", id: item.id })}
                className="rounded-lg border border-border-subtle px-3 py-1.5 text-xs text-primary disabled:opacity-40"
              >
                {t("adminSettings.operations.download")}
              </button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}
