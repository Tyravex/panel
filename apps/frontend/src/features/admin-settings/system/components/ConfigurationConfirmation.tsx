import { useState } from "react";
import { Eye, EyeOff, ShieldCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { formStyles } from "@/shared/ui/form/styles";

export function ConfigurationConfirmation({
  password,
  onPasswordChange,
  busy,
  canConfirm,
  onConfirm,
  onCancel,
  error,
  actionLabel,
}: {
  password: string;
  onPasswordChange(value: string): void;
  busy: boolean;
  canConfirm: boolean;
  onConfirm(): void;
  onCancel(): void;
  error?: string;
  actionLabel?: string;
}) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy && canConfirm && password) onConfirm();
      }}
    >
      <label className="block space-y-2 text-sm">
        <span>{t("adminSettings.configuration.confirmPassword")}</span>
        <span className="relative block">
          <input
            type={visible ? "text" : "password"}
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => onPasswordChange(event.target.value)}
            disabled={busy}
            placeholder={t("adminSettings.changePreview.passwordPlaceholder")}
            className={`${formStyles.input} pr-12`}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => setVisible((value) => !value)}
            aria-label={t(
              visible
                ? "adminSettings.changePreview.hidePassword"
                : "adminSettings.changePreview.showPassword",
            )}
            aria-pressed={visible}
            className="absolute inset-y-0 right-1 flex w-10 items-center justify-center rounded-lg text-text-secondary hover:text-text-primary focus-visible:outline focus-visible:outline-primary"
          >
            {visible ? (
              <EyeOff size={16} aria-hidden="true" />
            ) : (
              <Eye size={16} aria-hidden="true" />
            )}
          </button>
        </span>
      </label>
      {error && (
        <p role="alert" className="text-sm text-status-danger">
          {t(`adminSettings.configuration.${error}`)}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-1.5 text-xs text-text-secondary">
          <ShieldCheck size={14} aria-hidden="true" />
          {t("adminSettings.changePreview.audited")}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className={formStyles.secondary}
          >
            {t("common.cancel")}
          </button>
          <button
            type="submit"
            disabled={busy || !password || !canConfirm}
            className={formStyles.primary}
          >
            {t(busy ? "common.saving" : (actionLabel ?? "common.save"))}
          </button>
        </div>
      </div>
    </form>
  );
}
