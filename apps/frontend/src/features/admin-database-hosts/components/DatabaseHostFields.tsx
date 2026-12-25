import { useTranslation } from "react-i18next";
import { FormSection } from "@/shared/ui/form/FormSection";
import { formStyles } from "@/shared/ui/form/styles";
import { HostField } from "./HostField";
import type { HostForm } from "../model/host-form";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { PrivateField } from "@/shared/privacy/ui/PrivateValue";
import { databaseEngines, selectHostEngine } from "../model/host-form";
import type { ServiceDatabaseEngine } from "@shared/types";
export function DatabaseHostFields({
  form,
  set,
  setForm,
  id,
  identityLocked,
}: {
  form: HostForm;
  set: <K extends keyof HostForm>(key: K, value: HostForm[K]) => void;
  setForm: (form: HostForm) => void;
  id?: string;
  identityLocked: boolean;
}) {
  const { t } = useTranslation();
  const [showPassword, setShowPassword] = useState(false);
  return (
    <>
      <FormSection
        title={t("serviceDatabases.adminHosts.connectionSection")}
        description={t("serviceDatabases.adminHosts.connectionHelp")}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <HostField label={t("serviceDatabases.name")}>
            {(fieldId) => (
              <input
                id={fieldId}
                className={formStyles.input}
                required
                maxLength={100}
                value={form.name}
                onChange={(event) => set("name", event.target.value)}
              />
            )}
          </HostField>
          <HostField label={t("serviceDatabases.engine")}>
            {(fieldId) => (
              <select
                id={fieldId}
                className={formStyles.input}
                disabled={identityLocked}
                value={form.engine}
                onChange={(event) =>
                  setForm(
                    selectHostEngine(
                      form,
                      event.target.value as ServiceDatabaseEngine,
                    ),
                  )
                }
              >
                {databaseEngines.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </select>
            )}
          </HostField>
          <HostField
            label={t("serviceDatabases.hostname")}
            hint={t("serviceDatabases.adminHosts.addressHelp")}
          >
            {(fieldId) => (
              <PrivateField>
                <input
                  id={fieldId}
                  className={formStyles.input}
                  required
                  maxLength={253}
                  disabled={identityLocked}
                  value={form.hostname}
                  placeholder="127.0.0.1"
                  onChange={(event) => set("hostname", event.target.value)}
                />
              </PrivateField>
            )}
          </HostField>
          <HostField
            label={t("serviceDatabases.port")}
            hint={t("serviceDatabases.adminHosts.portHelp")}
          >
            {(fieldId) => (
              <input
                id={fieldId}
                className={formStyles.input}
                type="number"
                required
                min={1}
                max={65535}
                disabled={identityLocked}
                value={form.port}
                onChange={(event) => set("port", Number(event.target.value))}
              />
            )}
          </HostField>
        </div>
        {identityLocked && (
          <p className="text-xs text-amber-300">
            {t("serviceDatabases.adminHosts.identityLocked")}
          </p>
        )}
      </FormSection>
      <FormSection
        title={t("serviceDatabases.adminHosts.credentialsSection")}
        description={t("serviceDatabases.adminHosts.credentialsHelp")}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <HostField label={t("serviceDatabases.adminUsername")}>
            {(fieldId) => (
              <input
                id={fieldId}
                className={formStyles.input}
                required
                maxLength={128}
                autoComplete="off"
                value={form.username}
                onChange={(event) => set("username", event.target.value)}
              />
            )}
          </HostField>
          <HostField
            label={t("serviceDatabases.adminPassword")}
            hint={t(
              id
                ? "serviceDatabases.keepPassword"
                : "serviceDatabases.adminHosts.passwordHelp",
            )}
          >
            {(fieldId) => (
              <PrivateField kind="secret">
                <span className="relative block">
                  <input
                    id={fieldId}
                    className={`${formStyles.input} pr-10`}
                    type={showPassword ? "text" : "password"}
                    required={!id}
                    maxLength={1024}
                    autoComplete="new-password"
                    value={form.password}
                    placeholder={id ? t("serviceDatabases.keepPassword") : ""}
                    onChange={(event) => set("password", event.target.value)}
                  />
                  <button
                    type="button"
                    className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-text-secondary hover:text-text-primary"
                    aria-label={t(
                      `serviceDatabases.adminHosts.${showPassword ? "hidePassword" : "showPassword"}`,
                    )}
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </span>
              </PrivateField>
            )}
          </HostField>
          {form.engine === "mongodb" && (
            <HostField
              label={t("serviceDatabases.authDatabase")}
              hint={t("serviceDatabases.adminHosts.authHelp")}
            >
              {(fieldId) => (
                <input
                  id={fieldId}
                  className={formStyles.input}
                  maxLength={64}
                  value={form.authDatabase}
                  placeholder="admin"
                  onChange={(event) => set("authDatabase", event.target.value)}
                />
              )}
            </HostField>
          )}
        </div>
        {id && (
          <p className="text-xs text-text-secondary">
            {t("serviceDatabases.adminHosts.passwordKept")}
          </p>
        )}
      </FormSection>
    </>
  );
}
