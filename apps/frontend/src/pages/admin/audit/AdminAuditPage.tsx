import { useAuthStore } from "@/shared/session/model/auth.store";
import { AdminAuditContent } from "@/features/admin-audit/AdminAuditContent";

export const AdminAuditPage = () => {
  const user = useAuthStore((state) => state.user);
  const sessionVersion = useAuthStore((state) => state.sessionVersion);
  return (
    <AdminAuditContent
      permissions={user?.permissions ?? []}
      sessionKey={`${user?.id ?? "anonymous"}:${sessionVersion}`}
    />
  );
};
