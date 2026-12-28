import { useEffect, useRef, useState } from "react";
import { Clock3, ShieldCheck, UserRound } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ServiceInvitationSummary } from "@shared/types";
import { serviceDate } from "@/entities/service/lib/serviceFormatting";
import { resolveWorkspaceProfile } from "../../workspace/profiles/workspaceProfiles";
import { ServiceIdentityIcon } from "../../identity/ServiceIdentityIcon";

export function ServiceInvitationCard({
  invitation: row,
  onDecide,
}: {
  invitation: ServiceInvitationSummary;
  onDecide: (accepted: boolean) => Promise<void>;
}) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language ?? "en";
  const [busy, setBusy] = useState<"accept" | "decline">();
  const [error, setError] = useState(false);
  const pending = useRef(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);
  const profile = resolveWorkspaceProfile(row.serviceCategoryKey);
  const expiry = Date.parse(row.expiresAt);
  const expired = !Number.isFinite(expiry) || expiry <= now;
  const permissions = [...new Set(row.permissions)];
  const permissionName = (permission: string) =>
    t(`serviceMembers.permissions.${permission.replace(/:/g, "_")}`, {
      defaultValue: permission,
    });
  const decide = async (accepted: boolean) => {
    if (pending.current || expired) return;
    pending.current = true;
    setBusy(accepted ? "accept" : "decline");
    setError(false);
    try {
      await onDecide(accepted);
    } catch {
      setError(true);
    } finally {
      pending.current = false;
      setBusy(undefined);
    }
  };
  return (
    <article aria-label={row.serviceName ?? row.serviceId} className="p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <div className="flex min-w-0 flex-1 items-start gap-4">
          <ServiceIdentityIcon
            id={row.serviceId}
            profile={profile}
            installed={false}
            className="size-12 rounded-xl"
          />
          <div className="min-w-0 flex-1">
            <h3 className="break-words font-semibold text-text-primary">
              {row.serviceName ?? row.serviceId}
            </h3>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-xs text-text-secondary">
              <span className="inline-flex items-center gap-1.5">
                <UserRound size={13} aria-hidden="true" />
                {t("serviceMembers.invitedBy", {
                  name:
                    row.inviterUsername ?? t("serviceMembers.unknownInviter"),
                })}
              </span>
              <span
                className={
                  expired
                    ? "inline-flex items-center gap-1.5 text-amber-300"
                    : "inline-flex items-center gap-1.5"
                }
              >
                <Clock3 size={13} aria-hidden="true" />
                {expired
                  ? t("serviceMembers.expired")
                  : t("serviceMembers.expires", {
                      date: serviceDate(row.expiresAt, language),
                    })}
              </span>
            </div>
            <p className="mt-2 break-words text-xs text-text-secondary">
              {t("serviceMembers.accessPreview", {
                permissions: permissions
                  .slice(0, 3)
                  .map(permissionName)
                  .join(", "),
              })}
              {permissions.length > 3 &&
                ` · ${t("serviceMembers.morePermissions", { count: permissions.length - 3 })}`}
            </p>
            <details className="mt-3 text-xs">
              <summary className="w-fit cursor-pointer font-medium text-primary hover:underline">
                {t("serviceMembers.viewPermissions")}
              </summary>
              <ul className="mt-3 grid gap-2 rounded-xl border border-border-subtle bg-background p-3 sm:grid-cols-2">
                {permissions.map((permission) => (
                  <li key={permission} className="flex items-start gap-2">
                    <ShieldCheck
                      size={14}
                      className="mt-0.5 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                    <span className="break-words">
                      {permissionName(permission)}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2 sm:pt-1">
          <button
            type="button"
            disabled={!!busy || expired}
            onClick={() => void decide(false)}
            className="rounded-xl border border-border-subtle px-4 py-2 text-sm text-text-secondary hover:bg-white/5 disabled:opacity-40"
          >
            {t(
              busy === "decline"
                ? "serviceMembers.declining"
                : "serviceMembers.decline",
            )}
          </button>
          <button
            type="button"
            disabled={!!busy || expired}
            onClick={() => void decide(true)}
            className="rounded-xl bg-primary px-4 py-2 text-sm font-medium text-white hover:brightness-110 disabled:opacity-40"
          >
            {t(
              busy === "accept"
                ? "serviceMembers.accepting"
                : "serviceMembers.accept",
            )}
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-300">
          {t("serviceMembers.failed")}
        </p>
      )}
    </article>
  );
}
