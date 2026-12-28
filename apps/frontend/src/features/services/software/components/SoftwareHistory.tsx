import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { ServiceSoftwareView } from "@shared/types";
import { serviceDate } from "@/entities/service/lib/serviceFormatting";
export function SoftwareHistory({
  view,
  admin = false,
}: {
  view: ServiceSoftwareView;
  admin?: boolean;
}) {
  const { t, i18n } = useTranslation();
  return (
    <section className="overflow-hidden rounded-2xl border border-border-subtle bg-surface">
      <h2 className="border-b border-border-subtle p-5 text-lg font-semibold">
        {t("services.software.history")}
      </h2>
      {!view.history.length ? (
        <p className="p-5 text-sm text-text-secondary">
          {t("services.software.emptyHistory")}
        </p>
      ) : (
        <ul className="divide-y divide-border-subtle">
          {view.history.map((op) => (
            <li
              key={op.id}
              className="flex flex-wrap items-center justify-between gap-3 p-5"
            >
              <div>
                <p className="font-medium">
                  {t(`services.software.actions.${op.action}`)} ·{" "}
                  {op.target.engine}
                  {op.target.gameVersion ? ` · ${op.target.gameVersion}` : ""}
                </p>
                <p className="mt-1 text-xs text-text-secondary">
                  {serviceDate(
                    op.createdAt,
                    i18n.resolvedLanguage ?? i18n.language,
                  )}{" "}
                  · {op.id}
                </p>
                {op.errorCode && (
                  <p className="mt-2 text-sm text-amber-300">
                    {t(`services.software.errors.${op.errorCode}`, {
                      defaultValue: t("services.software.operationFailed"),
                    })}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-3">
                <span
                  className={`rounded-full px-3 py-1 text-xs ${op.status === "COMPLETED" ? "bg-emerald-400/10 text-emerald-300" : op.status === "FAILED" || op.status === "UNKNOWN" ? "bg-red-400/10 text-red-300" : "bg-primary/10 text-primary"}`}
                >
                  {t(`services.software.status.${op.status}`)}
                </span>
                {op.backupId &&
                  view.canManage &&
                  ["COMPLETED", "FAILED", "UNKNOWN"].includes(op.status) &&
                  (!view.active ||
                    (view.active.id === op.id &&
                      view.active.status !== "EXECUTING")) && (
                    <Link
                      to={`${admin ? "/admin" : ""}/services/${view.serviceId}/software/change?action=RESTORE&restore=${op.id}`}
                      className="text-sm text-primary hover:underline"
                    >
                      {t("services.software.restore")}
                    </Link>
                  )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
