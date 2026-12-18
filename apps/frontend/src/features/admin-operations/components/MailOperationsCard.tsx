import { Mail, Settings2 } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { useOperationReadiness } from "../hooks/useOperationReadiness";
import type { SystemOperationAction } from "../hooks/useSystemOperationActions";

export function MailOperationsCard({
  query,
  permissions,
  busy,
  onAction,
}: {
  query: ReturnType<typeof useOperationReadiness>["mail"];
  permissions: readonly string[];
  busy: boolean;
  onAction(action: SystemOperationAction): void;
}) {
  const { t } = useTranslation(),
    label = (key: string) => t(`adminSettings.operations.${key}`);
  return (
    <section
      aria-label={label("mailTest")}
      className="space-y-3 rounded-xl border border-border-subtle bg-surface p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Mail size={17} />
          {label("mailTest")}
        </h2>
        <span
          className={`rounded-lg border px-2 py-0.5 text-xs ${query.data?.ready ? "border-status-success/30 text-status-success" : "border-status-warning/30 text-status-warning"}`}
        >
          {query.isPending
            ? t("common.loading")
            : label(query.data?.ready ? "ready" : "setupRequired")}
        </span>
      </div>
      <p className="text-xs leading-5 text-text-secondary">
        {label("mailTestHelp")}
      </p>
      <p className="text-xs leading-5 text-text-secondary">
        {t("adminSettings.workspace.operations.verifyMailHelp")}
      </p>
      {query.isError && (
        <p role="alert" className="text-sm text-status-danger">
          {t("adminSettings.workspace.operations.readinessFailed")}
        </p>
      )}
      {!query.isPending && !query.data?.ready && (
        <p className="text-xs text-text-secondary">{label("mailSetup")}</p>
      )}
      <div className="flex flex-wrap gap-2">
        {permissions.includes("mail:manage") && (
          <>
            <button
              type="button"
              disabled={busy || query.isPending || query.isError}
              onClick={() => onAction({ type: "verifyMail" })}
              className="rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-sm font-semibold text-primary disabled:opacity-40"
            >
              {t("adminSettings.workspace.operations.verifyMail")}
            </button>
            <button
              type="button"
              disabled={busy || query.isError || !query.data?.ready}
              onClick={() => onAction({ type: "testMail" })}
              className="rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white disabled:opacity-40"
            >
              {label("testMail")}
            </button>
          </>
        )}
        <Link
          to="/admin/settings/system/mail"
          className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle px-3 py-2 text-sm"
        >
          <Settings2 size={14} />
          {t("adminSettings.workspace.operations.mailSettings")}
        </Link>
      </div>
    </section>
  );
}
