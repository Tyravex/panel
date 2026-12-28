import { ProjectSourcePicker } from "../../files/ProjectSourcePicker";
import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { getApiErrorMessage } from "@/shared/lib/errors/getApiErrorMessage";
import { workspaceError } from "@/entities/service/lib/workspaceError";
import { ServiceProfilePicker } from "../../profiles/ServiceProfilePicker";
import { profileProject } from "../../profiles/profileSelection";
import { ServiceApplicationCatalog } from "../../profiles/ServiceApplicationCatalog";
import { ServiceEggPicker } from "../../profiles/ServiceEggPicker";
import type { ServiceEggOption } from "../../api/adminServicesApi";
import { ServiceProjectFields } from "../../components/ServiceProjectFields";
import { serviceSelectClass } from "../../lib/serviceForm";
import {
  serviceConfigurationApi,
  type OwnerServiceConfiguration,
} from "../api/serviceConfigurationApi";
import {
  configurationFields,
  configurationInput,
  type ConfigurationFields,
} from "../lib/configurationForm";

export const ServiceSourceConfigurationForm = ({
  configuration,
  disabled,
  onSaved,
  onEditingChange,
}: {
  configuration: OwnerServiceConfiguration;
  disabled: boolean;
  onSaved: (result: OwnerServiceConfiguration) => Promise<unknown>;
  onEditingChange?: (blocked: boolean) => void;
}) => {
  const { t } = useTranslation();
  const [fields, setFields] = useState(() =>
    configurationFields(configuration),
  );
  const [baseline, setBaseline] = useState(() => ({
    fields: configurationFields(configuration),
    revision: configuration.updatedAt,
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [saved, setSaved] = useState(false);
  const [eggs, setEggs] = useState<ServiceEggOption[]>([]);
  const [loadingEggs, setLoadingEggs] = useState(true);
  const [eggError, setEggError] = useState<unknown>(null);
  useEffect(() => {
    const controller = new AbortController();
    void serviceConfigurationApi
      .eggs(controller.signal, configuration.id)
      .then((available) => {
        if (!controller.signal.aborted) setEggs(available);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) setEggError(() => reason);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingEggs(false);
      });
    return () => controller.abort();
  }, [configuration.id]);
  const dirty = JSON.stringify(fields) !== JSON.stringify(baseline.fields);
  useEffect(() => {
    onEditingChange?.(dirty || busy);
  }, [dirty, busy, onEditingChange]);
  useEffect(() => () => onEditingChange?.(false), [onEditingChange]);
  const guard = useUnsavedChanges(dirty);
  useEffect(() => {
    const incoming = configurationFields(configuration);
    // Secret-only saves advance the revision without dropping pending source edits.
    if (JSON.stringify(incoming) === JSON.stringify(baseline.fields))
      setBaseline((current) =>
        current.revision === configuration.updatedAt
          ? current
          : { ...current, revision: configuration.updatedAt },
      );
    else if (!dirty) {
      setFields(incoming);
      setBaseline({ fields: incoming, revision: configuration.updatedAt });
    }
    // Reconcile only when a server snapshot changes, never on local edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configuration]);
  const change = (key: keyof ConfigurationFields, value: string) => {
    setSaved(false);
    setFields((current) => ({ ...current, [key]: value }));
  };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || disabled || !configuration.editable || !dirty) return;
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      const result = await serviceConfigurationApi.update(
        configuration.id,
        configurationInput(fields, baseline.fields, baseline.revision),
      );
      const fresh = configurationFields(result);
      setFields(fresh);
      setBaseline({ fields: fresh, revision: result.updatedAt });
      guard.markSaved();
      await onSaved(result);
      setSaved(true);
    } catch (reason) {
      setError(() => reason);
    } finally {
      setBusy(false);
    }
  };
  const selectedEgg = eggs.find((egg) => egg.id === fields.eggId);
  const catalog =
    selectedEgg?.manifest.catalog ??
    (fields.eggId === configuration.egg?.id
      ? configuration.egg?.catalog
      : null);
  const profile = catalog?.profiles.find(
    (entry) => entry.id === (fields.profileId || catalog.defaultProfile),
  );
  const runtimeVersion =
    fields.runtimeVersion || profile?.runtimeVersion || catalog?.defaultVersion;
  const image =
    catalog?.versions.find((entry) => entry.version === runtimeVersion)
      ?.image ??
    selectedEgg?.manifest.runtime.image ??
    configuration.dockerImage;
  const errorMessage = !error
    ? ""
    : getApiErrorMessage(error) === "PUBLIC_GIT_PROJECT_REQUIRED"
      ? t("adminServices.installationBlockers.PUBLIC_GIT_PROJECT_REQUIRED")
      : workspaceError(error, t);
  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="space-y-4 rounded-2xl border border-border-subtle bg-surface p-6"
    >
      <h2 className="text-xl font-semibold">
        {t("services.configuration.sourceTitle")}
      </h2>
      {!configuration.editable && (
        <p role="status">{t("services.configuration.sourceLocked")}</p>
      )}
      {errorMessage && <p role="alert">{errorMessage}</p>}
      {saved && <p role="status">{t("services.configuration.saved")}</p>}
      {!!eggError && <p role="alert">{workspaceError(eggError, t)}</p>}
      <fieldset
        disabled={busy || disabled || !configuration.editable}
        className="grid gap-4 md:grid-cols-2"
      >
        <ProjectSourcePicker
          value={fields.sourceType}
          onChange={(sourceType) => {
            setSaved(false);
            setFields((current) => ({ ...current, sourceType }));
          }}
        />
        {fields.sourceType === "APPLICATION" && (
          <ServiceApplicationCatalog
            eggs={eggs}
            category={configuration.category.key}
            onSelect={(egg, profileId) => {
              const project = profileProject(egg.manifest.catalog!, profileId);
              setSaved(false);
              setFields((current) => ({
                ...current,
                sourceType: "APPLICATION",
                eggId: egg.id,
                profileId,
                runtimeVersion: "",
                projectRepositoryUrl: "",
                projectRef: "",
                projectSubdirectory: ".",
                ...project,
              }));
            }}
          />
        )}
        <ServiceEggPicker
          eggs={eggs}
          value={fields.eggId}
          category={configuration.category.key}
          loading={loadingEggs}
          fallbackName={configuration.egg?.name}
          canReadCatalog={false}
          onChange={(eggId) => {
            if (eggId && eggId !== fields.eggId) {
              setSaved(false);
              setFields((current) => ({
                ...current,
                eggId,
                profileId: "",
                runtimeVersion: "",
                projectRepositoryUrl: "",
                projectRef: "",
                projectSubdirectory: ".",
              }));
            }
          }}
        />
        {fields.eggId !== baseline.fields.eggId && (
          <p role="status" className="text-amber-300 md:col-span-2">
            {t("adminServices.eggChangeClearsEnvironment")}
          </p>
        )}
        {fields.sourceType === "GIT" && (
          <ServiceProjectFields
            value={fields}
            onChange={change}
            commit={configuration.eggConfiguration?.projectCommit}
          />
        )}
        {catalog && (
          <>
            <ServiceProfilePicker
              catalog={catalog}
              value={fields.profileId}
              onChange={(id) => {
                change("profileId", id);
                change("runtimeVersion", "");
              }}
              onApplySource={() => {
                const project = profileProject(catalog, fields.profileId);
                if (project) {
                  setSaved(false);
                  setFields((current) => ({
                    ...current,
                    sourceType: "APPLICATION",
                    ...project,
                  }));
                }
              }}
            />
            <label className="space-y-2">
              <span>{t("adminServices.runtimeVersion")}</span>
              <select
                className={serviceSelectClass}
                value={fields.runtimeVersion}
                onChange={(event) =>
                  change("runtimeVersion", event.target.value)
                }
              >
                <option value="">{t("adminServices.eggDefault")}</option>
                {catalog.versions.map((version) => (
                  <option key={version.version} value={version.version}>
                    {version.version}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        <p className="break-all font-mono text-sm md:col-span-2">{image}</p>
        <div className="flex gap-3 md:col-span-2">
          <button
            disabled={!dirty}
            className="rounded-xl bg-primary px-5 py-3 text-white disabled:opacity-50"
          >
            {t("common.save")}
          </button>
          <button
            type="button"
            disabled={!dirty}
            className="rounded-xl border border-border-subtle px-5 py-3 disabled:opacity-50"
            onClick={() => {
              const fresh = configurationFields(configuration);
              setFields(fresh);
              setBaseline({ fields: fresh, revision: configuration.updatedAt });
              setSaved(false);
              setError("");
            }}
          >
            {t("common.cancel")}
          </button>
        </div>
      </fieldset>
    </form>
  );
};
