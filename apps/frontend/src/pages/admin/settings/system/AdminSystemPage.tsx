import { useAuthStore } from "@/app/store/auth.store";
import { AdminSettingsLayout } from "@/features/admin-settings/components/AdminSettingsLayout";
import { SystemOverview } from "@/features/admin-settings/system/components/SystemOverview";
import { SystemDiagnosticsPanel } from "@/features/admin-settings/system/components/SystemDiagnosticsPanel";
export function AdminSystemPage({
  diagnostics = false,
}: {
  diagnostics?: boolean;
}) {
  const permissions = useAuthStore((state) => state.user?.permissions) ?? [];

  const user = useAuthStore((state) => state.user),
    version = useAuthStore((state) => state.sessionVersion);
  return (
    <AdminSettingsLayout permissions={permissions} activeTab="system">
      {diagnostics ? (
        <SystemDiagnosticsPanel sessionKey={`${user?.id}:${version}`} />
      ) : (
        <SystemOverview
          permissions={user?.permissions ?? []}
          sessionKey={`${user?.id}:${version}`}
        />
      )}
    </AdminSettingsLayout>
  );
}
