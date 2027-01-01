import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import type { OwnerServiceConfiguration } from "@shared/types";
import { serviceConfigurationApi } from "../../configuration/api/serviceConfigurationApi";
import { workspaceError } from "@/entities/service/lib/workspaceError";
import { useServicePermission } from "../../access/ServiceAccessContext";

/** Saving a preset changes only the installation selection; schedules require separate consent. */
export function CompiledGameProfilePicker({
  configuration,
  disabled,
  onSaved,
}: {
  configuration: OwnerServiceConfiguration;
  disabled: boolean;
  onSaved: () => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const catalog = configuration.egg?.catalog;
  const isRust = catalog?.gameRecipe === "rust";
  const current =
    configuration.eggConfiguration?.profileId ?? catalog?.defaultProfile ?? "";
  const [profile, setProfile] = useState(current),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const canManage = useServicePermission("service:software:manage");
  if (!catalog?.gameRecipe || !catalog.profiles.length) return null;
  const locked = disabled || busy || !canManage || !configuration.editable;
  async function save(event: FormEvent) {
    event.preventDefault();
    if (locked || profile === current) return;
    setBusy(true);
    setError("");
    try {
      await serviceConfigurationApi.update(configuration.id, {
        expectedUpdatedAt: configuration.updatedAt,
        profileId: profile,
      });
      await onSaved();
    } catch (e) {
      setError(workspaceError(e, t));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      onSubmit={(event) => void save(event)}
      className="space-y-3 rounded-xl border border-border-subtle bg-surface p-4"
    >
      <h3 className="font-semibold">
        {t(
          isRust
            ? "services.rust.profileTitle"
            : "services.compiledGames.profileTitle",
        )}
      </h3>
      <p className="text-sm text-text-secondary">
        {t(
          isRust
            ? "services.rust.profileHelp"
            : "services.compiledGames.profileHelp",
        )}
      </p>
      {error && (
        <p role="alert" className="text-red-300">
          {error}
        </p>
      )}
      <label className="block space-y-2 text-sm">
        <span>{t("services.profiles.select")}</span>
        <select
          className="w-full rounded-lg border border-border-subtle bg-app p-2"
          disabled={locked}
          value={profile}
          onChange={(event) => setProfile(event.target.value)}
        >
          {catalog!.profiles.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.name}
            </option>
          ))}
        </select>
      </label>
      <p className="text-sm text-amber-200">
        {t(
          isRust
            ? "services.rust.noImplicitWipe"
            : "services.compiledGames.profileNotice",
        )}
      </p>
      {!configuration.editable && (
        <p className="text-xs text-text-secondary">
          {t("services.configuration.sourceLocked")}
        </p>
      )}
      <button
        className="rounded-lg bg-primary px-3 py-2 text-sm disabled:opacity-40"
        disabled={locked || profile === current}
      >
        {t("common.save")}
      </button>
    </form>
  );
}
