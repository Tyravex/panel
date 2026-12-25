import { useScopedState } from "@/shared/lib/state/useScopedState";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { adminServicesApi } from "../api/adminServicesApi";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";

export const ServiceInstallationReadiness = ({
  serviceId,
  onReady,
}: {
  serviceId: string;
  onReady?: (ready: boolean) => void;
}) => {
  const { t } = useTranslation();

  const [updates, setUpdates] = useState<
    Awaited<ReturnType<typeof adminServicesApi.updates>>
  >([]);

  const [revision, setRevision] = useState(0);
  const [error, setError] = useScopedState([serviceId, onReady, revision], "");
  const [updatesError, setUpdatesError] = useScopedState(
    [serviceId, onReady, revision],
    "",
  );
  const [readiness, setReadiness] = useScopedState<Awaited<
    ReturnType<typeof adminServicesApi.compatibility>
  > | null>([serviceId, onReady, revision], null);
  useEffect(() => {
    let active = true;
    onReady?.(false);
    void Promise.allSettled([
      adminServicesApi.compatibility(serviceId),
      adminServicesApi.updates(serviceId),
    ]).then(([status, versions]) => {
      if (!active) return;
      if (status.status === "fulfilled") {
        setReadiness(status.value);
        onReady?.(status.value.ready);
      } else setError(getApiErrorMessage(status.reason));
      if (versions.status === "fulfilled") setUpdates(versions.value);
      else {
        setUpdates([]);
        setUpdatesError(getApiErrorMessage(versions.reason));
      }
    });
    return () => {
      active = false;
    };
  }, [serviceId, onReady, revision, setError, setReadiness, setUpdatesError]);
  return (
    <section className="space-y-3 rounded-2xl border border-border-subtle p-6">
      <h2 className="text-xl font-semibold">
        {t("adminServices.installationReadiness")}
      </h2>
      <button
        type="button"
        className="rounded-lg border border-border-subtle px-3 py-2"
        onClick={() => setRevision((value) => value + 1)}
      >
        {t("common.refresh")}
      </button>
      {error && <p role="alert">{error}</p>}
      {!readiness && !error && <p role="status">{t("common.loading")}</p>}
      {updatesError && (
        <p className="text-sm text-amber-300">
          {t("adminServices.updateCheckFailed")}: {updatesError}
        </p>
      )}
      {readiness?.ready && (
        <p className="text-emerald-300" role="status">
          {t("adminServices.readyToInstall")}
        </p>
      )}
      {readiness?.blockers.includes("MINECRAFT_CONFIGURATION_REQUIRED") && (
        <Link
          className="inline-flex text-primary underline"
          to={`/admin/services/${serviceId}/minecraft`}
        >
          {t("services.minecraft.title")}
        </Link>
      )}
      {readiness && (
        <>
          <ul className="space-y-2">
            {readiness.blockers.map((blocker) => (
              <li className="text-amber-300" key={blocker}>
                {t(`adminServices.installationBlockers.${blocker}`)}
              </li>
            ))}
          </ul>
          {!!readiness.missingVariables.length && (
            <p className="font-mono text-sm">
              {readiness.missingVariables.join(", ")}
            </p>
          )}
        </>
      )}
      {!!updates.length && (
        <div className="space-y-2">
          <h3 className="font-semibold">
            {t("adminServices.availableEggUpdates")}
          </h3>
          <p className="text-sm text-text-secondary">
            {t("adminServices.manualEggUpdates")}
          </p>
          {updates.map((egg) => (
            <Link
              className="block text-primary"
              key={egg.id}
              to={`/admin/eggs/${egg.id}`}
            >
              {egg.name} · {egg.version}
            </Link>
          ))}
        </div>
      )}
    </section>
  );
};
