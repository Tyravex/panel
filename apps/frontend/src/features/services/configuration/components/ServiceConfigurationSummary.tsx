import { useTranslation } from "react-i18next";
import type { OwnerServiceConfiguration } from "../api/serviceConfigurationApi";
import { ServiceStatus } from "../../components/ServiceStatus";

export const ServiceConfigurationSummary = ({
  configuration,
}: {
  configuration: OwnerServiceConfiguration;
}) => {
  const { t } = useTranslation();
  const rows: [string, string][] = [];
  if (configuration.egg !== undefined)
    rows.push([
      t("services.configuration.egg"),
      configuration.egg
        ? `${configuration.egg.name} · ${configuration.egg.version}`
        : t("adminServices.noEgg"),
    ]);
  if (configuration.node !== undefined)
    rows.push([
      t("services.configuration.node"),
      configuration.node?.name ?? t("adminServices.unassigned"),
    ]);
  for (const [field, suffix] of [
    ["memoryMb", "MiB"],
    ["cpuPercent", "%"],
    ["diskMb", "MiB"],
  ] as const) {
    const value = configuration[field];
    if (value !== undefined)
      rows.push([
        t(`adminServices.resources.${field}`),
        value === null ? "—" : `${value} ${suffix}`,
      ]);
  }
  return (
    <section className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-6">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-xl font-semibold">{configuration.name}</h2>
        <ServiceStatus
          kind="installation"
          status={configuration.installStatus}
        />
      </div>
      {rows.length > 0 && (
        <>
          <p className="text-sm text-text-secondary">
            {t("services.configuration.allocationNote")}
          </p>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-text-secondary">{label}</dt>
                <dd className="mt-1 break-all font-medium">{value}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </section>
  );
};
