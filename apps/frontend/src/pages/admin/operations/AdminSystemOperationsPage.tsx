import { useAuthStore } from "@/shared/session/model/auth.store";
import { SystemOperationsWorkspace } from "@/features/admin-operations/components/SystemOperationsWorkspace";

export function AdminSystemOperationsPage() {
  const user = useAuthStore((state) => state.user),
    session = useAuthStore((state) => state.sessionVersion);
  // Permission changes discard cached task families and any open password confirmation immediately.
  const key = `${user?.id}:${session}:${[...(user?.permissions ?? [])].sort().join("|")}`;
  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-5">
      <SystemOperationsWorkspace
        key={key}
        sessionKey={key}
        permissions={user?.permissions ?? []}
      />
    </div>
  );
}
