import { useId } from "react";
import { CheckCircle2, CircleAlert, ShieldCheck } from "lucide-react";
import type { useSetupWizard } from "../../model/useSetupWizard";
import { useSetupTranslation } from "../../model/useSetupTranslation";
import { setupField } from "../setupStyles";
import { SetupField } from "../fields/SetupField";
import { SetupPasswordField } from "../fields/SetupPasswordField";

export function OwnerStep({
  wizard,
}: {
  wizard: ReturnType<typeof useSetupWizard>;
}) {
  const { t } = useSetupTranslation();
  const { input, setInput } = wizard;
  const statusId = useId();
  const repeated = wizard.repeatPassword.length > 0;
  const matches = input.owner.password === wizard.repeatPassword;
  return (
    <>
      <p className="flex items-start gap-2 text-sm text-text-secondary">
        <ShieldCheck size={20} aria-hidden="true" />
        {t("ownerHelp")}
      </p>
      {(["username", "email"] as const).map((key) => (
        <SetupField key={key} label={t(key)} help={t(`${key}Help`)}>
          {(id) => (
            <input
              id={id}
              required
              type={key === "username" ? "text" : "email"}
              autoComplete={key}
              maxLength={key === "username" ? 32 : 254}
              className={setupField}
              value={input.owner[key]}
              onChange={(event) =>
                setInput((value) => ({
                  ...value,
                  owner: { ...value.owner, [key]: event.target.value },
                }))
              }
            />
          )}
        </SetupField>
      ))}
      <SetupPasswordField
        label={t("password")}
        help={t("passwordHelp")}
        value={input.owner.password}
        onChange={(password) =>
          setInput((value) => ({
            ...value,
            owner: { ...value.owner, password },
          }))
        }
      />
      <SetupPasswordField
        label={t("confirmPassword")}
        help={t("confirmPasswordHelp")}
        value={wizard.repeatPassword}
        onChange={wizard.setRepeatPassword}
        invalid={repeated && !matches}
        describedBy={repeated ? statusId : undefined}
      />
      {repeated && (
        <p
          id={statusId}
          role="status"
          className={`flex items-center gap-2 text-sm ${matches ? "text-emerald-400" : "text-red-400"}`}
        >
          {matches ? (
            <CheckCircle2 size={16} aria-hidden="true" />
          ) : (
            <CircleAlert size={16} aria-hidden="true" />
          )}
          {t(matches ? "passwordsMatch" : "passwordsMismatch")}
        </p>
      )}
      <p className="text-sm text-text-secondary">{t("passwordHelp")}</p>
    </>
  );
}
