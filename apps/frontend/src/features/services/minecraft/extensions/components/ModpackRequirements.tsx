import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";

/** Treat remote error details as untrusted display data, never as an instruction to install. */
export function ModpackRequirements({
  error,
  id,
  admin,
}: {
  error: unknown;
  id: string;
  admin: boolean;
}) {
  const { t } = useTranslation();
  const response = (
    error as {
      response?: {
        data?: {
          message?: unknown;
          requirements?: {
            engine?: unknown;
            gameVersion?: unknown;
            loaderVersion?: unknown;
          };
        };
      };
    } | null
  )?.response?.data;
  const data = response?.requirements;
  if (
    response?.message !== "MC_MODPACK_LOADER_VERSION_REQUIRED" ||
    !data ||
    typeof data.engine !== "string" ||
    !["fabric", "forge", "neoforge"].includes(data.engine) ||
    typeof data.gameVersion !== "string" ||
    !/^[A-Za-z0-9][A-Za-z0-9._+-]{0,99}$/.test(data.gameVersion) ||
    typeof data.loaderVersion !== "string" ||
    !/^[A-Za-z0-9][A-Za-z0-9._+-]{0,99}$/.test(data.loaderVersion)
  )
    return null;
  const params = new URLSearchParams({
    engine: data.engine,
    gameVersion: data.gameVersion,
    engineVersion: data.loaderVersion,
  });
  return (
    <aside className="my-3 space-y-3 rounded-xl border border-amber-400/25 p-3 text-sm">
      <p>
        {t("services.minecraftExtensions.requirements", {
          engine: data.engine,
          game: data.gameVersion,
          loader: data.loaderVersion,
        })}
      </p>
      <p className="text-xs text-text-secondary">
        {t("services.minecraftExtensions.requirementsHelp")}
      </p>
      <Link
        className="mc-button inline-block text-primary"
        to={`${admin ? "/admin" : ""}/services/${encodeURIComponent(id)}/${admin ? "software" : "version"}/change?${params}`}
      >
        {t("services.minecraftExtensions.openSoftware")}
      </Link>
    </aside>
  );
}
