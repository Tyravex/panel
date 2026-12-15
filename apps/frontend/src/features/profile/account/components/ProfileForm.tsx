import { useTranslation } from "react-i18next";
import { useProfile } from "../hooks/useProfile";
import { FormSection } from "@/shared/ui/form/FormSection";
import { formStyles } from "@/shared/ui/form/styles";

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
    <FormSection
      title={t("profile.workspace.personalDetails")}
      description={t("profile.optionalNamesHint")}
    >
      <form onSubmit={submit} className="space-y-4">
        <fieldset disabled={isSaving} className="grid gap-4 sm:grid-cols-2">
          {(["firstName", "lastName"] as const).map((key) => (
            <label
              key={key}
              className="block min-w-0 space-y-2 text-sm font-medium"
            >
              <span>{t("profile." + key)}</span>
              <input
                type="text"
                autoComplete={
                  key === "firstName" ? "given-name" : "family-name"
                }
                maxLength={80}
                value={key === "firstName" ? firstName : lastName}
                onChange={(event) =>
                  (key === "firstName" ? setFirstName : setLastName)(
                    event.target.value,
                  )
                }
                placeholder={t("profile." + key + "Placeholder")}
                className={formStyles.input}
              />
            </label>
          ))}
        </fieldset>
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
        <div className={formStyles.actions}>
          <button
            type="submit"
            disabled={
              isSaving ||
              !user ||
              (firstName === (user.firstName ?? "") &&
                lastName === (user.lastName ?? ""))
            }
            className={formStyles.primary}
          >
            {t(isSaving ? "profile.saving" : "profile.save")}
          </button>
        </div>
      </form>
    </FormSection>
  );
};
