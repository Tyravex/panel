import { AppliedDeployment } from "../environment/AppliedDeployment";
import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import type { useSetupWizard } from "../../model/useSetupWizard";
import { useSetupTranslation } from "../../model/useSetupTranslation";
import { setupButton, setupField } from "../setupStyles";
import { SetupField } from "../fields/SetupField";
import { EnvironmentChecks } from "../environment/EnvironmentChecks";

export function EnvironmentStep({
  wizard,
}: {
  wizard: ReturnType<typeof useSetupWizard>;
}) {
  const { t } = useSetupTranslation();
  const [mode, setMode] = useState<"basic" | "advanced">("basic");
  const [editingCode, setEditingCode] = useState(false);
  const ready = wizard.checks?.ready === true;
  return (
    <>
      <SetupField label={t("installationMode")} help={t("advancedHelp")}>
        {(id) => (
          <select
            id={id}
            className={setupField}
            value={mode}
            onChange={(event) => setMode(event.target.value as typeof mode)}
          >
            <option value="basic">{t("basic")}</option>
            <option value="advanced">{t("advanced")}</option>
          </select>
        )}
      </SetupField>
      <p className="text-sm text-text-secondary">
        {t(mode === "basic" ? "basicHelp" : "advancedHelp")}
      </p>
      {ready && !editingCode ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3 text-sm">
          <span className="flex items-center gap-2 text-emerald-400">
            <CheckCircle2 size={17} aria-hidden="true" />
            {t("codeVerified")}
          </span>
          <button
            type="button"
            className="rounded px-2 py-1 text-primary hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
            onClick={() => setEditingCode(true)}
          >
            {t("changeCode")}
          </button>
        </div>
      ) : (
        <>
          <SetupField
            label={t("token")}
            help={
              <div className="space-y-2">
                <p>{t("tokenHelp")}</p>
                <p>{t("tokenLocationHelp")}</p>
                <code className="block break-all">
                  D:\Tyravex-SetupPreview\setup-token
                </code>
                <code className="block break-all">
                  /opt/tyravex/setup-token
                </code>
              </div>
            }
          >
            {(id) => (
              <input
                id={id}
                className={setupField}
                type="password"
                autoComplete="off"
                value={wizard.token}
                maxLength={64}
                onChange={(event) => wizard.setToken(event.target.value.trim())}
              />
            )}
          </SetupField>
          <p className="text-sm text-text-secondary">{t("tokenHelp")}</p>
          <button
            type="button"
            className={setupButton}
            disabled={wizard.busy || wizard.retrySeconds > 0 || wizard.token.length !== 64}
            onClick={() => {
              void wizard.check().then(() => setEditingCode(false));
            }}
          >
            {t("check")}
          </button>
        </>
      )}
      {wizard.checks && (
        <EnvironmentChecks checks={wizard.checks} input={wizard.input} />
      )}
      {mode === "advanced" && (
        <AppliedDeployment deployment={wizard.checks?.deployment} />
      )}
    </>
  );
}
