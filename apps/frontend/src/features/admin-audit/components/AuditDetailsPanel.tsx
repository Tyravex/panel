import {
  Dialog,
  DialogBackdrop,
  DialogPanel,
  DialogTitle,
} from "@headlessui/react";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { AuditEntry } from "@shared/types";
import { auditChanges, valueText } from "../lib/auditPresentation";
import { AuditActionBadge } from "./AuditActionBadge";
import { AuditIdentity, AuditTarget } from "./AuditEntries";
import { AuditCopyValue } from "./AuditCopyValue";

export function AuditDetailsPanel({
  entry,
  permissions,
  onClose,
}: {
  entry: AuditEntry | null;
  permissions: readonly string[];
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const changes = auditChanges(entry?.metadata);
  return (
    <Dialog open={entry !== null} onClose={onClose} className="relative z-[90]">
      <DialogBackdrop className="fixed inset-0 bg-black/65 backdrop-blur-sm" />
      <div className="fixed inset-0 flex justify-end">
        <DialogPanel className="flex h-full w-full max-w-2xl flex-col border-l border-border-subtle bg-background shadow-2xl">
          <header className="flex items-center justify-between border-b border-border-subtle p-5">
            <DialogTitle className="text-xl font-semibold">
              {t("adminAudit.entryDetails")}
            </DialogTitle>
            <button
              type="button"
              onClick={onClose}
              aria-label={t("common.close")}
              className="rounded-lg p-2 hover:bg-white/10"
            >
              <X size={20} />
            </button>
          </header>
          {entry && (
            <div className="space-y-6 overflow-y-auto p-5 sm:p-6">
              <div className="space-y-3">
                <AuditActionBadge action={entry.action} />
                <p className="text-sm text-text-secondary">
                  <time dateTime={entry.createdAt}>
                    {new Intl.DateTimeFormat(i18n.resolvedLanguage ?? "en", {
                      dateStyle: "full",
                      timeStyle: "long",
                    }).format(new Date(entry.createdAt))}
                  </time>
                </p>
                <AuditCopyValue value={entry.id} />
              </div>
              <section className="grid gap-5 rounded-xl border border-border-subtle bg-surface p-4 sm:grid-cols-2">
                <div>
                  <h3 className="mb-3 text-xs uppercase tracking-wide text-text-secondary">
                    {t("adminAudit.actorSearch")}
                  </h3>
                  <AuditIdentity entry={entry} permissions={permissions} />
                </div>
                <div>
                  <h3 className="mb-3 text-xs uppercase tracking-wide text-text-secondary">
                    {t("adminAudit.target")}
                  </h3>
                  <AuditTarget entry={entry} permissions={permissions} />
                </div>
              </section>
              {changes.length > 0 ? (
                <section>
                  <h3 className="mb-3 font-semibold">
                    {t("adminAudit.changes")}
                  </h3>
                  <div className="overflow-x-auto rounded-xl border border-border-subtle">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-surface text-text-secondary">
                        <tr>
                          {["field", "before", "after"].map((key) => (
                            <th key={key} className="p-3">
                              {t(`adminAudit.${key}`)}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {changes.map((change) => (
                          <tr
                            key={change.field}
                            className="border-t border-border-subtle align-top"
                          >
                            <td className="p-3">
                              {t(`adminAudit.fields.${change.field}`, {
                                defaultValue: change.field,
                              })}
                            </td>
                            <td className="max-w-56 break-words whitespace-pre-wrap p-3 text-rose-300">
                              {valueText(change.before)}
                            </td>
                            <td className="max-w-56 break-words whitespace-pre-wrap p-3 text-emerald-300">
                              {valueText(change.after)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              ) : (
                <p className="text-sm text-text-secondary">
                  {t("adminAudit.noComparison")}
                </p>
              )}
              <details className="rounded-xl border border-border-subtle bg-surface p-4">
                <summary className="cursor-pointer text-sm font-medium">
                  {t("adminAudit.technicalDetails")}
                </summary>
                <dl className="mt-4 grid grid-cols-[auto_1fr] gap-3 text-xs">
                  <dt>{t("adminAudit.action")}</dt>
                  <dd className="break-all font-mono">{entry.action}</dd>
                  <dt>{t("adminAudit.target")}</dt>
                  <dd className="font-mono">{entry.targetType}</dd>
                  <dt>UTC</dt>
                  <dd className="break-all font-mono">{entry.createdAt}</dd>
                </dl>
                <pre className="mt-4 max-h-96 overflow-auto rounded-lg bg-background p-3 text-xs">
                  {JSON.stringify(entry.metadata, null, 2) ?? "null"}
                </pre>
              </details>
            </div>
          )}
        </DialogPanel>
      </div>
    </Dialog>
  );
}
