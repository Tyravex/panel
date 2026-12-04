import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useServiceSoftware } from "../../software/hooks/useServiceSoftware";
import { useServicePermission } from "../../access/ServiceAccessContext";
export function ServiceAdvancedSettings({
  id,
  installed,
}: {
  id: string;
  installed: boolean;
}) {
  const canRead = useServicePermission("service:software:view");
  const { t } = useTranslation(),
    software = useServiceSoftware(id, installed && canRead);
  return (
    <section className="space-y-4 rounded-2xl border border-amber-400/25 bg-surface p-5">
      <h1 className="text-xl font-semibold">
        {t("services.settings.sections.advanced.title")}
      </h1>
      <p className="text-sm text-text-secondary">
        {t("services.settings.advancedHelp")}
      </p>
      {installed ? (
        <div className="flex flex-wrap gap-3">
          <Link
            to={`/services/${id}/software`}
            aria-disabled={!canRead}
            title={!canRead ? t("services.access.menuDenied") : undefined}
            onClick={(event) => {
              if (!canRead) event.preventDefault();
            }}
            className="rounded-xl border border-border-subtle px-4 py-2 text-sm text-primary"
          >
            {t("services.software.history")}
          </Link>
          {software.data?.canManage && !software.data.active && (
            <Link
              to={`/services/${id}/software/change?action=REINSTALL`}
              className="rounded-xl border border-amber-400/30 px-4 py-2 text-sm text-amber-300"
            >
              {t("services.software.actions.REINSTALL")}
            </Link>
          )}
          {software.data?.canReset && !software.data.active && (
            <Link
              to={`/services/${id}/software/change?action=RESET`}
              className="rounded-xl border border-rose-400/30 px-4 py-2 text-sm text-rose-300"
            >
              {t("services.software.actions.RESET")}
            </Link>
          )}
        </div>
      ) : (
        <p className="text-sm text-text-secondary">
          {t("services.settings.afterInstall")}
        </p>
      )}
    </section>
  );
}
