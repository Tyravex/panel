import { environmentKeyEditable } from "./environmentKeys";
import { parseEnvironmentFile } from "./parseEnvironmentFile";
import { useEffect, useEffectEvent, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { workspaceError } from "../workspace/lib/workspaceError";
import { useUnsavedChanges } from "@/shared/lib/useUnsavedChanges";
import { usePrivateValue } from "@/shared/privacy/model/privacyMode.store";
import type {
  EnvironmentFormMetadata,
  EnvironmentVariable,
  ServiceEnvironmentFormApi,
} from "./types";

export const ServiceEnvironmentForm = ({
  serviceId,
  api,
  variables = [],
  disabled = false,
  onEditingChange,
  onSaved,
}: {
  serviceId: string;
  api: ServiceEnvironmentFormApi;
  variables?: EnvironmentVariable[];
  disabled?: boolean;
  onEditingChange?: (blocked: boolean) => void;
  onSaved?: () => Promise<unknown> | void;
}) => {
  const { t } = useTranslation();
  const privateSecrets = usePrivateValue("secret");
  const [metadata, setMetadata] = useState<EnvironmentFormMetadata | null>(
    null,
  );
  const [values, setValues] = useState<Record<string, string | null>>({});
  const [revealed, setRevealed] = useState<string[]>([]);
  const [custom, setCustom] = useState<string[]>([]);
  const [customName, setCustomName] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const dirty = Object.keys(values).length > 0;
  const guard = useUnsavedChanges(dirty);
  const reportLoadError = useEffectEvent((reason: unknown) => {
    setError(workspaceError(reason, t));
  });
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setMetadata(null);
    setValues({});
    void api
      .load(serviceId)
      .then((value) => {
        if (active) setMetadata(value);
      })
      .catch((reason) => {
        if (active) reportLoadError(reason);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [api, serviceId]);
  useEffect(() => {
    onEditingChange?.(dirty || busy || loading);
  }, [dirty, busy, loading, onEditingChange]);
  useEffect(() => () => onEditingChange?.(false), [onEditingChange]);
  const locked = disabled || metadata?.editable === false;
  const baseDeclarations = metadata?.variables ?? variables;
  const declaredKeys = new Set(
    baseDeclarations.map((variable) => variable.name),
  );
  const fileValues = metadata?.fileValues ?? {};
  const customKeys = [...new Set([...custom, ...Object.keys(fileValues)])];
  const declarations = [
    ...baseDeclarations,
    ...customKeys
      .filter(
        (name) => !baseDeclarations.some((variable) => variable.name === name),
      )
      .map((name) => ({ name, required: false, secret: true })),
  ];
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || loading || locked || !metadata || !dirty) return;
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      await api.save(serviceId, values);
      setValues({});
      guard.markSaved();
      const [fresh] = await Promise.all([api.load(serviceId), onSaved?.()]);
      setMetadata(fresh);
      setSaved(true);
    } catch (reason) {
      setError(workspaceError(reason, t));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      onSubmit={(event) => void save(event)}
      className="space-y-5 rounded-2xl border border-border-subtle p-6"
    >
      <h2 className="text-xl font-semibold">
        {t("adminServices.environment")}
      </h2>
      <p className="text-sm text-text-secondary">
        {t("adminServices.environmentNote")}
      </p>
      {error && <p role="alert">{error}</p>}
      {saved && <p role="status">{t("adminServices.environmentSaved")}</p>}
      {loading && <p role="status">{t("common.loading")}</p>}
      {locked && (
        <p role="status">{t("services.installation.environment.locked")}</p>
      )}
      {dirty && (
        <p className="text-amber-300">
          {t("services.installation.environment.unsaved")}
        </p>
      )}
      <fieldset
        disabled={busy || loading || !metadata || locked}
        className="space-y-4"
      >
        <div className="space-y-3 rounded-xl border border-border-subtle p-4">
          <p className="text-sm text-text-secondary">
            {t("services.live.environmentNote")}
          </p>
          <div className="flex flex-wrap gap-3">
            <input
              aria-label={t("services.live.variableName")}
              placeholder={t("services.envFile.variableExample")}
              value={customName}
              onChange={(event) => setCustomName(event.target.value)}
              className="rounded-lg border border-border-subtle bg-surface p-2"
            />
            <button
              type="button"
              className="rounded-lg border border-border-subtle px-3 py-2"
              onClick={() => {
                if (!/^[A-Z][A-Z0-9_]{0,63}$/.test(customName)) {
                  setError(t("services.live.invalidName"));
                  return;
                }
                setCustom((previous) => [
                  ...new Set([...previous, customName]),
                ]);
                setCustomName("");
              }}
            >
              {t("services.live.addVariable")}
            </button>
          </div>
          <label className="block text-sm">
            {t("services.live.importEnv")}
            <input
              type="file"
              accept=".env,text/plain"
              className="mt-2 block w-full text-xs"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                if (file.size > 65536) {
                  setError(t("services.live.envImportFailed"));
                  return;
                }
                void file
                  .text()
                  .then((text) => {
                    const imported = parseEnvironmentFile(text);
                    setCustom((previous) => [
                      ...new Set([...previous, ...Object.keys(imported)]),
                    ]);
                    setValues((previous) => ({ ...previous, ...imported }));
                    setSaved(false);
                    setError("");
                  })
                  .catch(() => setError(t("services.live.envImportFailed")));
              }}
            />
          </label>
        </div>
        {metadata?.fileStatus && (
          <div className="space-y-3 rounded-xl border border-border-subtle p-4">
            <p className="text-sm text-text-secondary">
              {t(`services.envFile.${metadata.fileStatus}`)}
            </p>
            {metadata.fileStatus === "loaded" && (
              <>
                <p className="text-xs text-amber-300">
                  {t("services.envFile.precedence")}
                </p>
                <button
                  type="button"
                  className="rounded-xl border border-border-subtle px-4 py-2 text-sm"
                  onClick={() => {
                    const selected = Object.fromEntries(
                      Object.entries(fileValues).filter(([name]) =>
                        environmentKeyEditable(name, declaredKeys),
                      ),
                    );
                    setValues((previous) => ({ ...previous, ...selected }));
                    setSaved(false);
                  }}
                >
                  {t("services.envFile.apply")}
                </button>
              </>
            )}
          </div>
        )}
        {declarations.map((variable) => (
          <div key={variable.name} className="flex flex-wrap items-end gap-3">
            <label className="min-w-0 flex-1 space-y-2">
              <span>
                {variable.name}
                {variable.required ? " *" : ""} ·{" "}
                {t(
                  Object.prototype.hasOwnProperty.call(
                    fileValues,
                    variable.name,
                  )
                    ? metadata?.configured.includes(variable.name)
                      ? "services.envFile.panelAndFile"
                      : "services.envFile.fileOnly"
                    : metadata?.configured.includes(variable.name)
                      ? "adminServices.valueConfigured"
                      : "adminServices.valueMissing",
                )}
              </span>
              <input
                disabled={!environmentKeyEditable(variable.name, declaredKeys)}
                type={
                  privateSecrets ||
                  (variable.secret && !revealed.includes(variable.name))
                    ? "password"
                    : "text"
                }
                autoComplete="off"
                maxLength={8192}
                className="w-full rounded-xl border border-border-subtle bg-surface p-3"
                value={
                  Object.prototype.hasOwnProperty.call(values, variable.name)
                    ? (values[variable.name] ?? "")
                    : (fileValues[variable.name] ?? "")
                }
                onChange={(event) => {
                  setSaved(false);
                  const value = event.target.value;
                  setValues((previous) => {
                    const next = { ...previous };
                    if (
                      value === "" &&
                      !Object.prototype.hasOwnProperty.call(
                        fileValues,
                        variable.name,
                      )
                    )
                      delete next[variable.name];
                    else next[variable.name] = value;
                    return next;
                  });
                }}
              />
              {!environmentKeyEditable(variable.name, declaredKeys) && (
                <span className="block text-xs text-amber-300">
                  {t("services.envFile.reserved")}
                </span>
              )}
              {Object.prototype.hasOwnProperty.call(
                fileValues,
                variable.name,
              ) && (
                <span className="block text-xs text-primary">
                  {t("services.envFile.source")}
                </span>
              )}
            </label>
            {variable.secret &&
              (Object.prototype.hasOwnProperty.call(
                fileValues,
                variable.name,
              ) ||
                (typeof values[variable.name] === "string" &&
                  values[variable.name] !== "")) && (
                <button
                  type="button"
                  disabled={privateSecrets}
                  title={
                    privateSecrets
                      ? t("Navbar.Privacy.revealBlocked")
                      : undefined
                  }
                  className="rounded-xl border border-border-subtle px-4 py-3 disabled:cursor-not-allowed disabled:opacity-50"
                  onClick={() =>
                    setRevealed((previous) =>
                      previous.includes(variable.name)
                        ? previous.filter((name) => name !== variable.name)
                        : [...previous, variable.name],
                    )
                  }
                >
                  {t(
                    !privateSecrets && revealed.includes(variable.name)
                      ? "services.envFile.hide"
                      : Object.prototype.hasOwnProperty.call(
                            fileValues,
                            variable.name,
                          )
                        ? "services.envFile.show"
                        : "services.envFile.showEntered",
                  )}
                </button>
              )}
            <button
              type="button"
              disabled={!environmentKeyEditable(variable.name, declaredKeys)}
              className="rounded-xl border border-border-subtle px-4 py-3 disabled:opacity-40"
              onClick={() => {
                setSaved(false);
                setValues((previous) => ({
                  ...previous,
                  [variable.name]: null,
                }));
              }}
            >
              {t("adminServices.removeValue")}
            </button>
            {values[variable.name] === null && (
              <span className="text-sm text-amber-300">
                {t("adminServices.valueWillBeRemoved")}
              </span>
            )}
          </div>
        ))}
        {!loading && metadata && !declarations.length && (
          <p>{t("services.installation.environment.empty")}</p>
        )}
        <div className="flex gap-3">
          <button
            disabled={!dirty}
            className="rounded-xl bg-primary px-5 py-3 text-white disabled:opacity-40"
          >
            {t("common.save")}
          </button>
          <button
            type="button"
            disabled={!dirty}
            className="rounded-xl border border-border-subtle px-5 py-3 disabled:opacity-40"
            onClick={() => {
              setValues({});
              setSaved(false);
            }}
          >
            {t("common.cancel")}
          </button>
        </div>
      </fieldset>
    </form>
  );
};
