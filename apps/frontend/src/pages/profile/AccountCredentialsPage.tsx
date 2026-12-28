import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { AccountPageLayout } from "@/layouts/account/AccountPageLayout";
import { CredentialManager } from "@/features/profile/credentials/components/CredentialManager";
export function AccountCredentialsPage({ kind }: { kind: "api" | "ssh" }) {
  const { t } = useTranslation();
  const id = useAuthStore((state) => state.user?.id),
    version = useAuthStore((state) => state.sessionVersion);
  return (
    <AccountPageLayout
      title={t(
        kind === "api"
          ? "profile.workspace.apiKeys"
          : "profile.workspace.sshKeys",
      )}
      description={t("profile.account.credentialsDescription")}
    >
      <CredentialManager key={`${id}:${version}:${kind}`} kind={kind} />
    </AccountPageLayout>
  );
}
