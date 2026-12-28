import { useRef, useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import axios from "axios";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/shared/api/client";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { useUser } from "@/shared/store/user";
import { useUnsavedChanges } from "@/shared/lib/unsaved-changes/useUnsavedChanges";
import { usePrivateValue } from "@/shared/privacy/model/privacyMode.store";

import { FormSection } from "@/shared/ui/form/FormSection";
import { formStyles } from "@/shared/ui/form/styles";

export function PasswordChangeForm() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const [values, setValues] = useState({
    currentPassword: "",
    newPassword: "",
    confirmation: "",
  });
  const [visible, setVisible] = useState(false);
  const privateSecrets = usePrivateValue("secret");
  const canReveal = visible && !privateSecrets;
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [error, setError] = useState("");
  const guard = useUnsavedChanges(Object.values(values).some(Boolean));
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending.current) return;
    setError("");
    if (values.newPassword !== values.confirmation) {
      setError("mismatch");
      return;
    }
    if (
      values.newPassword.length < 12 ||
      new TextEncoder().encode(values.newPassword).length > 72
    ) {
      setError("invalid");
      return;
    }
    const session = useAuthStore.getState().sessionVersion;
    const userId = useAuthStore.getState().user?.id;
    pending.current = true;
    setBusy(true);
    try {
      await api.patch("/user/security/password", {
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      if (
        useAuthStore.getState().sessionVersion !== session ||
        useAuthStore.getState().user?.id !== userId
      )
        return;
      guard.markSaved();
      setValues({ currentPassword: "", newPassword: "", confirmation: "" });
      useAuthStore.getState().logout();
      useUser.getState().setUser(null);
      client.clear();
      localStorage.removeItem("token");
      localStorage.removeItem("access_token");
      navigate("/login", { replace: true, state: { passwordChanged: true } });
    } catch (reason) {
      if (
        useAuthStore.getState().sessionVersion !== session ||
        useAuthStore.getState().user?.id !== userId
      )
        return;
      const code = axios.isAxiosError(reason)
        ? reason.response?.data?.message
        : null;
      setError(
        code === "CURRENT_PASSWORD_INCORRECT"
          ? "currentIncorrect"
          : code === "PASSWORD_UNCHANGED"
            ? "unchanged"
            : axios.isAxiosError(reason) && reason.response?.status === 429
              ? "rateLimited"
              : code === "INVALID_PASSWORD_INPUT"
                ? "invalid"
                : "failed",
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <FormSection
      id="password"
      title={t("profile.password.title")}
      description={t("profile.password.description")}
    >
      <form onSubmit={submit} className="space-y-4">
        <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
          {(["currentPassword", "newPassword", "confirmation"] as const).map(
            (key) => (
              <label
                key={key}
                className="block min-w-0 space-y-2 text-sm font-medium"
              >
                <span>{t("profile.password." + key)}</span>
                <input
                  required
                  autoComplete={
                    key === "currentPassword"
                      ? "current-password"
                      : "new-password"
                  }
                  type={canReveal ? "text" : "password"}
                  minLength={key === "currentPassword" ? 1 : 12}
                  maxLength={128}
                  value={values[key]}
                  onChange={(event) => {
                    setValues({ ...values, [key]: event.target.value });
                    setError("");
                  }}
                  className={formStyles.input}
                />
              </label>
            ),
          )}
          <div className="flex flex-col items-start justify-end gap-2">
            <p className="text-xs leading-5 text-text-secondary">
              {t("profile.password.requirements")}
            </p>
            <button
              type="button"
              aria-pressed={canReveal}
              disabled={privateSecrets}
              title={
                privateSecrets ? t("Navbar.Privacy.revealBlocked") : undefined
              }
              onClick={() => setVisible(!visible)}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg text-sm text-text-secondary hover:text-primary disabled:opacity-40"
            >
              {canReveal ? (
                <EyeOff size={16} aria-hidden="true" />
              ) : (
                <Eye size={16} aria-hidden="true" />
              )}
              {t(canReveal ? "profile.password.hide" : "profile.password.show")}
            </button>
          </div>
        </fieldset>
        <p className="text-xs leading-5 text-text-secondary">
          {t("profile.password.sessionNotice")}
        </p>
        {error && (
          <p role="alert" className="text-sm text-status-danger">
            {t("profile.password.errors." + error)}
          </p>
        )}
        <div className={formStyles.actions}>
          <button disabled={busy} className={formStyles.primary}>
            {t(busy ? "profile.saving" : "profile.password.submit")}
          </button>
        </div>
      </form>
    </FormSection>
  );
}
