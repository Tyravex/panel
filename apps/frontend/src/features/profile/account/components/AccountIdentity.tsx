import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { PrivateValue } from "@/shared/privacy/ui/PrivateValue";
import { FormSection } from "@/shared/ui/form/FormSection";
import { EmailVerification } from "../../security/components/EmailVerification";
import { EmailChangeForm } from "../../security/components/EmailChangeForm";

export function AccountIdentity({ sessionKey }: { sessionKey: string }) {
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);
  return (
    <FormSection
      title={t("profile.workspace.signInDetails")}
      description={t("profile.readOnlyHint")}
    >
      <dl className="grid gap-4 sm:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <dt className="text-xs font-medium text-text-secondary">
            {t("profile.username")}
          </dt>
          <dd className="break-words rounded-xl border border-border-subtle bg-background/50 px-3 py-2.5">
            {user?.username}
          </dd>
        </div>
        <div className="min-w-0 space-y-2">
          <dt className="text-xs font-medium text-text-secondary">
            {t("profile.email")}
          </dt>
          <dd className="break-all rounded-xl border border-border-subtle bg-background/50 px-3 py-2.5">
            <PrivateValue kind="email" value={user?.email} />
          </dd>
        </div>
      </dl>
      <EmailVerification sessionKey={sessionKey} embedded />
      <EmailChangeForm sessionKey={sessionKey} />
    </FormSection>
  );
}
