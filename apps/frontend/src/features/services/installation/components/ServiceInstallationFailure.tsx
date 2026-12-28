import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { api } from "@/shared/api/client";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { serviceInstallFailureCode, type ServiceJobSummary } from "@shared/types";

export function InstallationFailureMessage({ code }: { code: unknown }) {
  const { t } = useTranslation();
  const safeCode = serviceInstallFailureCode(code) ?? "SERVICE_INSTALL_FAILED";
  return (
    <p className="text-sm leading-6 text-status-danger">
      {t(`services.installation.failures.${safeCode}`)}
    </p>
  );
}

export function ServiceInstallationFailure({
  serviceId,
}: {
  serviceId: string;
}) {
  const { t } = useTranslation();
  const userId = useAuthStore((state) => state.user?.id);
  const sessionVersion = useAuthStore((state) => state.sessionVersion);
  const query = useQuery({
    queryKey: ["service-install-history", serviceId, userId, sessionVersion],
    queryFn: async ({ signal }) =>
      (
        await api.get<ServiceJobSummary[]>(
          `/services/${encodeURIComponent(serviceId)}/jobs/history`,
          { signal },
        )
      ).data,
    enabled: userId !== undefined,
    retry: false,
    gcTime: 0,
  });
  const job = query.data?.find((row) => row.type === "INSTALL");
  return (
    <section className="space-y-3 rounded-xl border border-status-danger/30 bg-status-danger/5 p-4">
      <h3 className="font-semibold">
        {t("services.installation.failureDetails")}
      </h3>
      {query.isPending && <p role="status">{t("common.loading")}</p>}
      {query.isError && (
        <p role="alert">{t("services.installation.failureLoadError")}</p>
      )}
      {job?.status === "FAILED" && (
        <InstallationFailureMessage code={job.errorCode} />
      )}
      {job && (
        <p className="font-mono text-xs text-text-secondary">#{job.id}</p>
      )}
      <button
        type="button"
        disabled={query.isFetching}
        onClick={() => void query.refetch()}
        className="rounded-lg border border-border-subtle px-3 py-2 text-sm disabled:opacity-40"
      >
        {t("common.refresh")}
      </button>
    </section>
  );
}
