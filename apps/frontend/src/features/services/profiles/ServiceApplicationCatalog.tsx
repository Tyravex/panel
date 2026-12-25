import { useScopedState } from "@/shared/lib/state/useScopedState";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { EggApplicationListing } from "@shared/types";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
import type { ServiceEggOption } from "../api/adminServicesApi";
import { serviceSelectClass } from "../lib/serviceForm";
import { applicationCatalogApi } from "./applicationCatalogApi";

const Applications = ({
  eggs,
  category,
  onSelect,
}: {
  eggs: ServiceEggOption[];
  category: string;
  onSelect: (egg: ServiceEggOption, profileId: string) => void;
}) => {
  const { t } = useTranslation();
  const [entries, setEntries] = useState<EggApplicationListing[]>([]);

  const [search, setSearch] = useState("");
  const [platform, setPlatform] = useState("");
  const [request, setRequest] = useState(0);
  const [loading, setLoading] = useScopedState([request], true);
  const [error, setError] = useScopedState([request], "");
  useEffect(() => {
    const controller = new AbortController();
    void applicationCatalogApi
      .get(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setEntries(result.applications);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) setError(getApiErrorMessage(reason));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [request, setError, setLoading]);
  const filtered = entries.filter(
    (entry) =>
      (!platform || entry.platform === platform) &&
      `${entry.name} ${entry.runtime} ${entry.description}`
        .toLocaleLowerCase()
        .includes(search.trim().toLocaleLowerCase()),
  );
  return (
    <div className="space-y-4">
      {loading && <p role="status">{t("common.loading")}</p>}
      {error && (
        <div role="alert">
          <p>{error}</p>
          <button
            type="button"
            className="text-primary underline"
            onClick={() => setRequest((value) => value + 1)}
          >
            {t("common.refresh")}
          </button>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-2">
          <span>{t("services.profiles.search")}</span>
          <input
            type="search"
            className={serviceSelectClass}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <label className="space-y-2">
          <span>{t("services.profiles.platform")}</span>
          <select
            className={serviceSelectClass}
            value={platform}
            onChange={(event) => setPlatform(event.target.value)}
          >
            <option value="">{t("services.profiles.allPlatforms")}</option>
            {["discord", "twitch", "teamspeak"].map((key) => (
              <option key={key} value={key}>
                {t(`services.profiles.platforms.${key}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!loading && !error && !filtered.length && (
        <p>{t("services.profiles.noApplications")}</p>
      )}
      <div className="grid max-h-[36rem] gap-3 overflow-y-auto md:grid-cols-2">
        {filtered.map((entry) => {
          const target = eggs.find(
            (egg) =>
              egg.manifest.id === entry.eggKey &&
              egg.manifest.category === category &&
              egg.manifest.catalog?.profiles.some(
                (profile) => profile.id === entry.profileId,
              ),
          );
          const selectable = entry.status === "INSTALLABLE" && !!target;
          return (
            <article
              key={entry.id}
              className="space-y-3 rounded-xl border border-border-subtle p-4"
            >
              <h4 className="font-semibold">{entry.name}</h4>
              <p className="text-xs text-text-secondary">
                {t(`services.profiles.platforms.${entry.platform}`)} ·{" "}
                {entry.runtime}
              </p>
              <p className="text-sm">{entry.description}</p>
              <p
                className={
                  selectable ? "text-sm text-primary" : "text-sm text-amber-300"
                }
              >
                {t(
                  entry.status === "PREVIEW"
                    ? "services.profiles.preview"
                    : selectable
                      ? "services.profiles.installerAvailable"
                      : "services.profiles.importRequired",
                )}
              </p>
              {!!entry.requirements.length && (
                <ul className="list-disc space-y-1 pl-5 text-sm text-text-secondary">
                  {entry.requirements.map((requirement) => (
                    <li key={requirement}>{requirement}</li>
                  ))}
                </ul>
              )}
              <a
                className="inline-block text-sm text-primary underline"
                href={entry.upstreamUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("services.profiles.upstream")}
              </a>
              <button
                type="button"
                disabled={!selectable}
                className="block rounded-lg bg-primary px-4 py-2 text-white disabled:opacity-40"
                onClick={() => {
                  if (target && entry.profileId && selectable)
                    onSelect(target, entry.profileId);
                }}
              >
                {t("services.profiles.useApplication")}
              </button>
            </article>
          );
        })}
      </div>
    </div>
  );
};

export const ServiceApplicationCatalog = (props: {
  eggs: ServiceEggOption[];
  category: string;
  onSelect: (egg: ServiceEggOption, profileId: string) => void;
}) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <section className="space-y-4 rounded-xl border border-border-subtle p-4 md:col-span-2">
      <button
        type="button"
        aria-expanded={open}
        className="text-left font-semibold text-primary"
        onClick={() => setOpen((value) => !value)}
      >
        {t("services.profiles.catalog")}
      </button>
      {open && (
        <>
          <p className="text-sm text-text-secondary">
            {t("services.profiles.catalogHelp")}
          </p>
          <Applications {...props} />
        </>
      )}
    </section>
  );
};
