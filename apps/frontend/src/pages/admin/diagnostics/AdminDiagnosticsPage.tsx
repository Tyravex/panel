import { useAuthStore } from "@/shared/session/model/auth.store";
import { SystemDiagnosticsPanel } from "@/features/admin-diagnostics/components/SystemDiagnosticsPanel";
export function AdminDiagnosticsPage() {
  const user = useAuthStore((state) => state.user),
    session = useAuthStore((state) => state.sessionVersion);
  return <SystemDiagnosticsPanel sessionKey={`${user?.id}:${session}`} />;
}
