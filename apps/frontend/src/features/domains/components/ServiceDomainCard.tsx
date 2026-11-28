import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CheckCircle2, Copy, Globe, Trash2 } from "lucide-react";
import type { ServiceDomainView } from "@shared/types";
import { DomainRecords } from "./DomainRecords";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";

export function ServiceDomainCard({
  domain,
  busy,
  enabled = true,
  onAction,
}: {
  domain: ServiceDomainView;
  busy: boolean;
  enabled?: boolean;
  onAction: (
    action: "check" | "remove" | "primary" | "alias" | "replace",
    value?: string,
  ) => void;
}) {
  const { t } = useTranslation();
  const [alias, setAlias] = useState(domain.alias);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const retired = ["REMOVING", "RELEASED"].includes(domain.status);
  const color =
    domain.status === "ACTIVE"
      ? "text-emerald-300 border-emerald-400/25 bg-emerald-400/5"
      : domain.status === "ERROR"
        ? "text-rose-300 border-rose-400/25 bg-rose-400/5"
        : "text-amber-200 border-amber-400/25 bg-amber-400/5";
  return (
    <article className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 break-all text-lg font-semibold">
            <Globe size={20} />
            <PrivateValue value={domain.hostname} />
          </h2>
          <p className="mt-1 text-xs text-text-secondary">
            {t(
              domain.kind === "MANAGED" ? "domains.managed" : "domains.custom",
            )}
            {domain.isPrimary && ` · ${t("domains.primary")}`}
          </p>
        </div>
        <span className={`rounded-full border px-3 py-1 text-xs ${color}`}>
          {t(`domains.status.${domain.status}`)}
        </span>
      </div>
      {domain.errorCode && (
        <p role="status" className="text-sm text-amber-200">
          {t(`domains.errors.${domain.errorCode}`, {
            defaultValue: t("domains.failed"),
          })}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <code className="select-all rounded-lg bg-background px-3 py-2 text-sm">
          <PrivateValue value={domain.connection} />
        </code>
        <button
          type="button"
          className="rounded-lg border border-border-subtle p-2"
          aria-label={t("domains.copy")}
          onClick={() => {
            void navigator.clipboard.writeText(domain.connection).then(
              () => {
                setCopied(true);
                setCopyError(false);
              },
              () => setCopyError(true),
            );
          }}
        >
          {copied ? <CheckCircle2 size={16} /> : <Copy size={16} />}
        </button>
        {copyError && <span role="alert">{t("domains.copyFailed")}</span>}
      </div>
      {!retired && (
        <>
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              onAction("alias", alias);
            }}
          >
            <label className="flex-1 text-xs">
              {t("domains.alias")}
              <input
                className="mt-1 block w-full rounded-lg border border-border-subtle bg-background p-2"
                maxLength={80}
                value={alias}
                disabled={busy}
                onChange={(event) => setAlias(event.target.value)}
              />
            </label>
            <button
              disabled={busy || alias === domain.alias}
              className="rounded-lg border border-border-subtle px-3 py-2 text-sm disabled:opacity-40"
            >
              {t("domains.save")}
            </button>
          </form>
          <details>
            <summary className="cursor-pointer text-sm text-primary">
              {t("domains.records")}
            </summary>
            <p className="my-3 text-xs text-text-secondary">
              {t(
                domain.kind === "CUSTOM"
                  ? "domains.customHelp"
                  : "domains.managedHelp",
              )}
            </p>
            <DomainRecords records={domain.records} />
          </details>
        </>
      )}
      <div className="flex flex-wrap gap-2 text-sm">
        {!retired && (
          <button
            type="button"
            disabled={busy || !enabled}
            onClick={() => onAction("replace")}
            className="rounded-lg border border-border-subtle px-3 py-2 disabled:opacity-40"
          >
            {t("domains.replace")}
          </button>
        )}
        <button
          type="button"
          disabled={busy || retired || !enabled}
          onClick={() => onAction("check")}
          className="rounded-lg border border-border-subtle px-3 py-2 disabled:opacity-40"
        >
          {t("domains.check")}
        </button>
        {!domain.isPrimary && !retired && (
          <button
            type="button"
            disabled={busy}
            onClick={() => onAction("primary")}
            className="rounded-lg border border-border-subtle px-3 py-2"
          >
            {t("domains.makePrimary")}
          </button>
        )}
        {!retired && (
          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirm(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-rose-400/25 px-3 py-2 text-rose-300"
          >
            <Trash2 size={15} />
            {t("domains.remove")}
          </button>
        )}
      </div>
      {confirm && (
        <div
          role="alert"
          className="rounded-xl border border-rose-400/25 p-3 text-sm"
        >
          <p>{t("domains.removeHelp")}</p>
          <div className="mt-3 flex gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setConfirm(false);
                onAction("remove");
              }}
              className="text-rose-300"
            >
              {t("domains.confirmRemove")}
            </button>
            <button type="button" onClick={() => setConfirm(false)}>
              {t("domains.cancel")}
            </button>
          </div>
        </div>
      )}
      {domain.checkedAt && (
        <p className="text-xs text-text-secondary">
          {t("domains.checkedAt")} {new Date(domain.checkedAt).toLocaleString()}
        </p>
      )}
    </article>
  );
}
