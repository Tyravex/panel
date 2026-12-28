import { useAuthStore } from "@/shared/session/model/auth.store";
import { useSetupTranslation } from "@/features/setup/model/useSetupTranslation";
import { SetupLayout } from "@/features/setup/ui/layout/SetupLayout";
import { SetupOnboarding } from "@/features/setup/ui/onboarding/SetupOnboarding";

export function AdminSetupOnboardingPage() {
  const { t } = useSetupTranslation();
  const actor = useAuthStore((state) => state.user);
  const session = useAuthStore((state) => state.sessionVersion);
  if (!actor?.roles?.includes("Owner"))
    return (
      <SetupLayout
        embedded
        title={t("onboardingTitle")}
        description={t("onboardingHelp")}
      >
        <section className="setup-card">
          <p role="alert">{t("ownerOnly")}</p>
        </section>
      </SetupLayout>
    );
  const sessionKey = String(actor.id) + ":" + String(session);
  return (
    <SetupOnboarding
      key={sessionKey}
      sessionKey={sessionKey}
      permissions={actor.permissions}
    />
  );
}
