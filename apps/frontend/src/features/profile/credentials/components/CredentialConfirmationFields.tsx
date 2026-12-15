import { useTranslation } from "react-i18next";
import { formStyles } from "@/shared/ui/form/styles";
import { usePrivateValue } from "@/shared/privacy/model/privacyMode.store";
export function CredentialConfirmationFields({
  password,
  code,
  onPassword,
  onCode,
  mfaEnabled,
}: {
  password: string;
  code: string;
  onPassword: (value: string) => void;
  onCode: (value: string) => void;
  mfaEnabled: boolean;
}) {
  const { t } = useTranslation();
  const privateSecrets = usePrivateValue("secret");
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="block space-y-2 text-sm">
        <span>{t("profile.security.password")}</span>
        <input
          type="password"
          autoComplete="current-password"
          maxLength={128}
          required
          value={password}
          onChange={(e) => onPassword(e.target.value)}
          className={formStyles.input}
        />
      </label>
      {mfaEnabled && (
        <label className="block space-y-2 text-sm">
          <span>{t("auth.security.code")}</span>
          <input
            type={privateSecrets ? "password" : "text"}
            autoComplete="one-time-code"
            maxLength={128}
            required
            value={code}
            onChange={(e) => onCode(e.target.value)}
            className={formStyles.input}
          />
        </label>
      )}
    </div>
  );
}
