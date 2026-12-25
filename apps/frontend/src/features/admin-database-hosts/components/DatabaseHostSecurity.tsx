import { useTranslation } from "react-i18next";
import { FormSection } from "@/shared/ui/form/FormSection";
import { formStyles } from "@/shared/ui/form/styles";
import { HostField } from "./HostField";
import type { HostForm } from "../model/host-form";
import { ToggleSwitch } from "@/shared/ui/form/ToggleSwitch";
import { InfoTip } from "@/shared/ui/InfoTip";
export function DatabaseHostSecurity({
  form,
  set,
  databaseCount,
}: {
  form: HostForm;
  set: <K extends keyof HostForm>(key: K, value: HostForm[K]) => void;
  databaseCount: number;
}) {
  const { t } = useTranslation();
  return (
    <FormSection title={t("serviceDatabases.adminHosts.securitySection")}>
      <HostField
        label={t("serviceDatabases.hostLimit")}
        hint={t("serviceDatabases.adminHosts.limitHelp")}
      >
        {(fieldId) => (
          <input
            id={fieldId}
            className={`${formStyles.input} sm:max-w-xs`}
            required
            type="number"
            min={Math.max(1, databaseCount)}
            max={100000}
            value={form.maxDatabases}
            onChange={(event) =>
              set("maxDatabases", Number(event.target.value))
            }
          />
        )}
      </HostField>
      <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle">
        <div className="flex items-center justify-between gap-4 p-3">
          <div className="space-y-1">
            <p className="flex items-center gap-2 text-sm font-medium">
              {t("serviceDatabases.tls")}
              <InfoTip label={t("serviceDatabases.tls")}>
                {t("serviceDatabases.adminHosts.tlsHelp")}
              </InfoTip>
            </p>
            <span
              className={`inline-flex rounded-md px-2 py-0.5 text-[11px] ${form.tls ? "bg-emerald-500/10 text-emerald-400" : "bg-red-500/10 text-red-300"}`}
            >
              {t(`serviceDatabases.${form.tls ? "enabled" : "disabled"}`)}
            </span>
          </div>
          <ToggleSwitch
            label={t("serviceDatabases.tls")}
            checked={form.tls}
            onChange={(value) => set("tls", value)}
          />
        </div>
        <div className="flex items-center justify-between gap-4 p-3">
          <div className="space-y-1">
            <p className="text-sm font-medium">
              {t("serviceDatabases.adminHosts.hostEnabled")}
            </p>
            <p className="text-xs text-text-secondary">
              {t("serviceDatabases.adminHosts.enabledHelp")}
            </p>
            <span
              className={`inline-flex rounded-md px-2 py-0.5 text-[11px] ${form.enabled ? "bg-emerald-500/10 text-emerald-400" : "bg-red-500/10 text-red-300"}`}
            >
              {t(`serviceDatabases.${form.enabled ? "enabled" : "disabled"}`)}
            </span>
          </div>
          <ToggleSwitch
            label={t("serviceDatabases.adminHosts.hostEnabled")}
            checked={form.enabled}
            onChange={(value) => set("enabled", value)}
          />
        </div>
      </div>
      {form.engine === "mysql" && !form.tls && (
        <HostField
          label={t("serviceDatabases.serverPublicKey")}
          hint={t("serviceDatabases.serverPublicKeyHelp")}
        >
          {(fieldId) => (
            <textarea
              id={fieldId}
              className={`${formStyles.input} min-h-28 font-mono text-xs`}
              maxLength={8192}
              value={form.serverPublicKey}
              onChange={(event) => set("serverPublicKey", event.target.value)}
            />
          )}
        </HostField>
      )}
    </FormSection>
  );
}
