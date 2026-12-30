import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
import type { useOwnerInstallationReadiness } from "../hooks/useOwnerInstallationReadiness";

export const OwnerInstallationReadiness = ({
  serviceId,
  query,
  configurationPage = false,
}: {
  serviceId: string;
  query: ReturnType<typeof useOwnerInstallationReadiness>;
  configurationPage?: boolean;
}) => {
  const { t } = useTranslation();
  const canManage = useAuthStore(
    (state) => !!state.user?.permissions?.includes("service:manage:any"),
  );
  return (
    <section className="space-y-3 rounded-xl border border-border-subtle p-4">
      <h4 className="font-semibold">
        {t("services.installation.readiness.title")}
      </h4>
      {query.isPending && <p role="status">{t("common.loading")}</p>}
      {query.isError && <p role="alert">{getApiErrorMessage(query.error)}</p>}
      {query.data && (
        <p className="text-sm text-text-secondary">
          {t(
            query.data.catalog?.install.mode === "minecraft-proxy"
              ? "services.proxy.help"
              : query.data.catalog?.install.mode === "minecraft"
                ? "services.minecraft.help"
                : query.data.catalog?.install.mode === "hytale" ||
                    query.data.catalog?.startup.mode === "7-days-to-die"
                  ? "services.games.configurationHelp"
                  : query.data.catalog?.install.mode === "native-archive"
                    ? "services.nativeGames.help"
                    : query.data.catalog?.install.mode === "steamcmd"
                      ? "services.steam.configurationHelp"
                      : "services.sources.installEmpty",
          )}
        </p>
      )}
      {query.data?.ready && (
        <p className="text-emerald-300">{t("adminServices.readyToInstall")}</p>
      )}
      {!!query.data?.blockers.length && (
        <ul className="space-y-2 text-amber-300">
          {query.data.blockers.map((code) => (
            <li key={code}>
              {t(`adminServices.installationBlockers.${code}`)}
            </li>
          ))}
        </ul>
      )}
      {!!query.data?.missingVariables.length && (
        <p>
          {t("services.installation.readiness.missing")}:{" "}
          <span className="font-mono">
            {query.data.missingVariables.join(", ")}
          </span>
        </p>
      )}
      {query.data && !query.data.ready && !configurationPage && (
        <Link
          className="block text-primary"
          to={`/services/${serviceId}/configuration`}
        >
          {t("services.configuration.action")}
        </Link>
      )}
      {configurationPage &&
        query.data &&
        query.data.blockers.some(
          (code) =>
            ![
              "VALHEIM_CONFIGURATION_INVALID",
              "SEVEN_DAYS_CONFIGURATION_INVALID",
              "HYTALE_PATCHLINE_INVALID",
              "HYTALE_DOWNLOAD_AUTH_REQUIRED",
              "HYTALE_SERVER_AUTH_REQUIRED",
              "REQUIRED_VARIABLES_MISSING",
              "PUBLIC_GIT_PROJECT_REQUIRED",
              "APPLICATION_PROFILE_REQUIRED",
              "PROJECT_FILES_REQUIRED",
              "PROJECT_PACKAGE_REQUIRED",
              "PROJECT_PACKAGE_INVALID",
              "PROJECT_START_SCRIPT_REQUIRED",
              "PROJECT_ENTRYPOINT_REQUIRED",
              "PROJECT_LOCKFILE_REQUIRED",
            ].includes(code),
        ) &&
        (canManage ? (
          <Link
            className="block text-primary"
            to={`/admin/services/${serviceId}/installation`}
          >
            {t("services.configuration.adminHelp")}
          </Link>
        ) : (
          <p className="text-sm text-text-secondary">
            {t("services.installation.readiness.contactAdmin")}
          </p>
        ))}
      <button
        type="button"
        className="rounded-lg border border-border-subtle px-3 py-2 disabled:opacity-50"
        disabled={query.isFetching}
        onClick={() => void query.refetch()}
      >
        {t("common.refresh")}
      </button>
    </section>
  );
};
