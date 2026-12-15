import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Avatar } from "@/shared/ui/avatar/Avatar";
import { auditModule, type AuditEntry } from "@shared/types";
import { actorName, targetName, targetLink } from "../lib/auditPresentation";
import { AuditActionBadge } from "./AuditActionBadge";
import { AuditCopyValue } from "./AuditCopyValue";

export function AuditIdentity({
  entry,
  permissions,
}: {
  entry: AuditEntry;
  permissions: readonly string[];
}) {
  const { t } = useTranslation();
  const name = actorName(entry) ?? t("adminAudit.unknownActor");
  const actorId = entry.actorSnapshot?.id ?? entry.actorId;
  return (
    <div className="flex items-center gap-3">
      <Avatar
        src={entry.actor?.avatar}
        name={name}
        className="size-9 text-xs"
      />
      <div className="min-w-0">
        <span className="block truncate font-medium">
          {actorId && permissions.includes("user:read") && entry.actor ? (
            <Link className="hover:text-primary" to={`/admin/users/${actorId}`}>
              {name}
            </Link>
          ) : (
            name
          )}
        </span>
        {actorId && (
          <span className="text-xs text-text-secondary">ID: {actorId}</span>
        )}
      </div>
    </div>
  );
}
export function AuditTarget({
  entry,
  permissions,
}: {
  entry: AuditEntry;
  permissions: readonly string[];
}) {
  const { t } = useTranslation();
  const href = targetLink(entry, permissions),
    name = targetName(entry);
  const label =
    name ||
    t(`adminAudit.targets.${entry.targetType.toUpperCase()}`, {
      defaultValue: entry.targetType,
    });
  return (
    <div className="max-w-64 space-y-1">
      <span className="block truncate font-medium" title={label}>
        {href ? (
          <Link className="hover:text-primary" to={href}>
            {label}
          </Link>
        ) : (
          label
        )}
      </span>
      <AuditCopyValue value={entry.targetId} />
    </div>
  );
}
export function AuditEntries({
  items,
  permissions,
  onSelect,
}: {
  items: AuditEntry[];
  permissions: readonly string[];
  onSelect: (entry: AuditEntry) => void;
}) {
  const { t, i18n } = useTranslation();
  const formatDate = (value: string) =>
    new Intl.DateTimeFormat(i18n.resolvedLanguage ?? "en", {
      dateStyle: "short",
      timeStyle: "medium",
    }).format(new Date(value));
  return (
    <>
      <div className="hidden overflow-x-auto lg:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border-subtle text-xs uppercase tracking-wide text-text-secondary">
            <tr>
              {["time", "actorSearch", "action", "target", "details"].map(
                (key) => (
                  <th key={key} className="px-4 py-3">
                    {t(`adminAudit.${key}`)}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {items.map((entry) => (
              <tr key={entry.id} className="hover:bg-white/[0.025]">
                <td className="whitespace-nowrap px-4 py-4 text-text-secondary">
                  <time dateTime={entry.createdAt} title={entry.createdAt}>
                    {formatDate(entry.createdAt)}
                  </time>
                </td>
                <td className="px-4 py-4">
                  <AuditIdentity entry={entry} permissions={permissions} />
                </td>
                <td className="px-4 py-4">
                  <AuditActionBadge action={entry.action} />
                  <span className="mt-1.5 block text-xs text-text-secondary">
                    {t(
                      `adminAudit.modules.${auditModule(entry.action, entry.targetType)}`,
                    )}
                  </span>
                </td>
                <td className="px-4 py-4">
                  <AuditTarget entry={entry} permissions={permissions} />
                </td>
                <td className="px-4 py-4">
                  <button
                    type="button"
                    className="rounded-lg border border-border-subtle px-3 py-2 text-xs hover:border-primary/50 hover:text-primary"
                    onClick={() => onSelect(entry)}
                  >
                    {t("adminAudit.view")}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="space-y-3 lg:hidden">
        {items.map((entry) => (
          <article
            key={entry.id}
            className="space-y-4 rounded-xl border border-border-subtle p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <AuditActionBadge action={entry.action} />
              <time
                className="text-xs text-text-secondary"
                dateTime={entry.createdAt}
              >
                {formatDate(entry.createdAt)}
              </time>
            </div>
            <AuditIdentity entry={entry} permissions={permissions} />
            <AuditTarget entry={entry} permissions={permissions} />
            <button
              type="button"
              className="w-full rounded-lg border border-border-subtle px-3 py-2 text-sm text-primary"
              onClick={() => onSelect(entry)}
            >
              {t("adminAudit.view")}
            </button>
          </article>
        ))}
      </div>
    </>
  );
}
