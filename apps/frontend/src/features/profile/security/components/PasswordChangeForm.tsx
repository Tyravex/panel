import { useRef, useState, type FormEvent } from "react";
import { Eye, EyeOff, ShieldCheck } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import axios from "axios";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/shared/api/client";
import { useAuthStore } from "@/app/store/auth.store";
import { useUser } from "@/shared/store/user";
import { useUnsavedChanges } from "@/shared/lib/useUnsavedChanges";
import { usePrivateValue } from "@/shared/privacy/model/privacyMode.store";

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
    <form
      onSubmit={submit}
      className="space-y-6 rounded-2xl border border-border-subtle bg-surface p-5 sm:p-7"
    >
      <div className="flex items-start gap-4">
        <span className="rounded-2xl bg-primary/15 p-3 text-primary">
          <ShieldCheck size={24} />
        </span>
        <div>
          <h2 className="text-xl font-semibold">
            {t("profile.password.title")}
          </h2>
          <p className="mt-1 text-sm text-text-secondary">
            {t("profile.password.description")}
          </p>
        </div>
      </div>
      <fieldset disabled={busy} className="max-w-xl space-y-5">
        {(["currentPassword", "newPassword", "confirmation"] as const).map(
          (key) => (
            <label key={key} className="block space-y-2 text-sm font-medium">
              <span>{t(`profile.password.${key}`)}</span>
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
                className="w-full rounded-xl border border-border-subtle bg-background p-3 outline-none focus:border-primary"
              />
            </label>
          ),
        )}
        <button
          type="button"
          aria-pressed={canReveal}
          disabled={privateSecrets}
          title={privateSecrets ? t("Navbar.Privacy.revealBlocked") : undefined}
          onClick={() => setVisible(!visible)}
          className="flex items-center gap-2 text-sm text-text-secondary hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
        >
          {canReveal ? <EyeOff size={17} /> : <Eye size={17} />}{" "}
          {t(canReveal ? "profile.password.hide" : "profile.password.show")}
        </button>
        <p className="text-xs leading-5 text-text-secondary">
          {t("profile.password.requirements")}
        </p>
      </fieldset>
      <p className="rounded-xl border border-status-warning/25 bg-status-warning/10 p-4 text-sm text-text-primary">
        {t("profile.password.sessionNotice")}
      </p>
      {error && (
        <p role="alert" className="text-sm text-status-danger">
          {t(`profile.password.errors.${error}`)}
        </p>
      )}
      <button
        disabled={busy}
        className="rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-background disabled:opacity-50"
      >
        {t(busy ? "profile.saving" : "profile.password.submit")}
      </button>
    </form>
  );
}
