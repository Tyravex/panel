import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/app/store/auth.store";
import { useServiceNetwork } from "./hooks/useServiceNetwork";
import { networkError } from "./networkError";
import { ServicePortTable } from "./components/ServicePortTable";
import { ServiceNetworkForm } from "./components/ServiceNetworkForm";

export function ServiceNetworkInfo({
  serviceId,
  admin = false,
  disabled = false,
  onSaved,
  onEditingChange,
}: {
  serviceId: string;
  admin?: boolean;
  disabled?: boolean;
  onSaved?: () => void | Promise<unknown>;
  onEditingChange?: (dirty: boolean) => void;
}) {
  const { t } = useTranslation();
  const permissions = useAuthStore((state) => state.user?.permissions) ?? [];
  const canEdit =
    !admin ||
    (permissions.includes("network:manage") &&
      permissions.includes("service:manage:any"));
  const query = useServiceNetwork(serviceId, admin);
  return (
    <section className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-5">
      <h2 className="text-xl font-semibold">{t("network.ui.portsTitle")}</h2>
      {query.isPending && <p role="status">{t("common.loading")}</p>}
      {query.isError && (
        <p role="alert" className="text-sm text-status-danger">
          {networkError(query.error, t)}
        </p>
      )}
      {query.data && (
        <>
          <p className="text-sm text-text-secondary">
            {t(
              query.data.requirements?.mode === "required"
                ? "network.ui.requiredHelp"
                : "network.ui.optionalHelp",
            )}
          </p>
          {!!query.data.blockers?.length && (
            <ul className="space-y-1 rounded-xl bg-status-warning/10 p-4 text-sm text-status-warning">
              {query.data.blockers.map((code) => (
                <li key={code}>{t(`network.errors.${code}`)}</li>
              ))}
            </ul>
          )}
          <ServicePortTable data={query.data} />
          {canEdit && (
            <ServiceNetworkForm
              data={query.data}
              admin={admin}
              disabled={disabled}
              onSaved={onSaved}
              onEditingChange={onEditingChange}
            />
          )}
        </>
      )}
    </section>
  );
}
