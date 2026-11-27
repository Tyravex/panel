import { useTranslation } from "react-i18next";
import { useProfile } from "../hooks/useProfile";
import { PrivateField } from "@/shared/privacy/ui/PrivateValue";

export const ProfileForm = () => {
  const { t } = useTranslation();

  const {
    user,
    firstName,
    lastName,
    setFirstName,
    setLastName,
    isSaving,
    error,
    success,
    submit,
  } = useProfile();

  return (
    <div className="rounded-2xl border border-border-subtle bg-surface p-5 sm:p-7">
      <div className="mb-6">
        <h2 className="text-xl font-semibold">{t("profile.accountDetails")}</h2>
        <p className="mt-1 text-sm text-text-secondary">
          {t("profile.readOnlyHint")}
        </p>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="profile-username"
            className="mb-2 block text-sm font-medium"
          >
            {t("profile.username")}
          </label>
          <input
            id="profile-username"
            value={user?.username ?? ""}
            readOnly
            className="w-full rounded-xl border border-border-subtle bg-surface p-3 text-text-secondary outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="profile-email"
            className="mb-2 block text-sm font-medium"
          >
            {t("profile.email")}
          </label>
          <PrivateField kind="email">
            <input
              id="profile-email"
              value={user?.email ?? ""}
              readOnly
              className="w-full rounded-xl border border-border-subtle bg-surface p-3 text-text-secondary outline-none"
            />
          </PrivateField>
        </div>
      </div>

      <form onSubmit={submit} className="space-y-5">
        <fieldset disabled={isSaving} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="profile-first-name"
                className="mb-2 block text-sm font-medium"
              >
                {t("profile.firstName")}
              </label>
              <input
                id="profile-first-name"
                type="text"
                autoComplete="given-name"
                maxLength={80}
                value={firstName}
                onChange={(event) => setFirstName(event.target.value)}
                placeholder={t("profile.firstNamePlaceholder")}
                className="w-full rounded-xl border border-border-subtle bg-background p-3 outline-none focus:border-primary"
              />
            </div>

            <div>
              <label
                htmlFor="profile-last-name"
                className="mb-2 block text-sm font-medium"
              >
                {t("profile.lastName")}
              </label>
              <input
                id="profile-last-name"
                type="text"
                autoComplete="family-name"
                maxLength={80}
                value={lastName}
                onChange={(event) => setLastName(event.target.value)}
                placeholder={t("profile.lastNamePlaceholder")}
                className="w-full rounded-xl border border-border-subtle bg-background p-3 outline-none focus:border-primary"
              />
            </div>
          </div>

          <p className="text-sm text-text-secondary">
            {t("profile.optionalNamesHint")}
          </p>

          {error && (
            <p role="alert" className="text-sm text-status-danger">
              {error}
            </p>
          )}

          {success && (
            <p role="status" className="text-sm text-status-success">
              {success}
            </p>
          )}

          <button
            type="submit"
            disabled={isSaving || !user}
            className="rounded-xl bg-primary px-6 py-3 font-semibold text-background transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSaving ? t("profile.saving") : t("profile.save")}
          </button>
        </fieldset>
      </form>
    </div>
  );
};
