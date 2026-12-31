import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { EggCatalogOptions } from "@shared/types";
import { serviceSelectClass } from "../lib/serviceForm";
import { selectedProfile } from "./profileSelection";

export const ServiceProfilePicker = ({
  catalog,
  value,
  onChange,
  onApplySource,
}: {
  catalog: EggCatalogOptions;
  value: string;
  onChange: (id: string) => void;
  onApplySource: () => void;
}) => {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const profile = selectedProfile(catalog, value);
  const application = profile?.application;
  const filtered = catalog.profiles.filter(
    (entry) =>
      entry.id === profile?.id ||
      `${entry.name} ${entry.application?.description ?? ""} ${entry.application?.author ?? ""}`
        .toLocaleLowerCase()
        .includes(search.toLocaleLowerCase()),
  );
  return (
    <section className="space-y-3 rounded-xl border border-border-subtle p-4 md:col-span-2">
      <label className="block space-y-2">
        <span>{t("services.profiles.search")}</span>
        <input
          className={serviceSelectClass}
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </label>
      <label className="block space-y-2">
        <span>{t("services.profiles.select")}</span>
        <select
          className={serviceSelectClass}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        >
          <option value="">{t("adminServices.eggDefault")}</option>
          {filtered.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.name}
              {entry.application ? ` · ${entry.application.author}` : ""}
            </option>
          ))}
        </select>
      </label>
      {application ? (
        <div className="space-y-2">
          <p>{application.description}</p>
          <p className="text-sm text-text-secondary">
            {application.author} · {application.version}
          </p>
          <a
            className="break-all text-primary underline"
            href={application.repositoryUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            {application.repositoryUrl}
          </a>
          {application.requirements && (
            <p className="text-sm text-amber-300">{application.requirements}</p>
          )}
          <button
            type="button"
            className="block rounded-lg border border-border-subtle px-4 py-2"
            onClick={onApplySource}
          >
            {t("services.profiles.applySource")}
          </button>
          <p className="text-sm text-text-secondary">
            {t("services.profiles.sourceHelp")}
          </p>
        </div>
      ) : (
        <p className="text-sm text-text-secondary">
          {t(
            catalog.gameRecipe === "rust"
              ? "services.rust.noImplicitWipe"
              : "services.profiles.customHelp",
          )}
        </p>
      )}
      {!!profile?.variables?.length && (
        <p className="break-all text-sm">
          {t("services.profiles.variables")}:{" "}
          {profile.variables
            .map(
              (variable) => `${variable.name}${variable.required ? " *" : ""}`,
            )
            .join(", ")}
        </p>
      )}
      <p className="text-sm text-amber-300">
        {t("services.profiles.credentialsWarning")}
      </p>
    </section>
  );
};
