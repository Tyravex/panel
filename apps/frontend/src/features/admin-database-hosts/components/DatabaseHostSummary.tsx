import { useTranslation } from "react-i18next";
import { ShieldCheck } from "lucide-react";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";
import { SurfaceCard } from "@/shared/ui/surface/SurfaceCard";
import { engineLabel, type HostForm } from "../model/host-form";
export function DatabaseHostSummary({
  form,
  databaseCount,
}: {
  form: HostForm;
  databaseCount: number;
}) {
  const { t } = useTranslation();
  return (
    <aside className="space-y-4 xl:sticky xl:top-20">
      <SurfaceCard className="space-y-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <ShieldCheck size={17} className="text-primary" />
          {t("serviceDatabases.adminHosts.summaryTitle")}
        </h2>
        <dl className="space-y-3 text-xs">
          {[
            ["engine", engineLabel(form.engine)],
            ["adminHosts.capacity", `${databaseCount} / ${form.maxDatabases}`],
            [
              "adminHosts.availability",
              t(`serviceDatabases.${form.enabled ? "enabled" : "disabled"}`),
            ],
          ].map(([key, value]) => (
            <div key={key} className="flex justify-between gap-3">
              <dt className="text-text-secondary">
                {t(`serviceDatabases.${key}`)}
              </dt>
              <dd className="text-right">{value}</dd>
            </div>
          ))}
          <div className="space-y-1 border-t border-border-subtle pt-3">
            <dt className="text-text-secondary">
              {t("serviceDatabases.hostname")}
            </dt>
            <dd className="break-all font-mono">
              <PrivateValue
                value={form.hostname ? `${form.hostname}:${form.port}` : "—"}
              />
            </dd>
          </div>
        </dl>
        <p className="border-t border-border-subtle pt-3 text-xs leading-5 text-text-secondary">
          {t("serviceDatabases.hostCredentialsHelp")}
        </p>
      </SurfaceCard>
    </aside>
  );
}
