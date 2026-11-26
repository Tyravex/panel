import { useAuthStore } from "@/app/store/auth.store";
import { PasswordChangeForm } from "./PasswordChangeForm";
import { MfaSettings } from "./MfaSettings";
import { SessionList } from "./SessionList";
import { EmailVerification } from "./EmailVerification";
export function AccountSecurityPanel() {
  const id = useAuthStore((state) => state.user?.id),
    version = useAuthStore((state) => state.sessionVersion),
    sessionKey = `${id}:${version}`;
  return (
    <div className="space-y-6">
      <PasswordChangeForm />
      <MfaSettings sessionKey={sessionKey} />
      <SessionList sessionKey={sessionKey} />
      <EmailVerification sessionKey={sessionKey} />
    </div>
  );
}
