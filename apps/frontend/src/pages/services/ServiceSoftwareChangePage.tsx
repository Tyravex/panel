import { ServiceSettingsShell } from "@/features/services/settings/ServiceSettingsShell";
import { SoftwareChangeForm } from "@/features/services/software/components/SoftwareChangeForm";
import { ServiceWorkspacePageShell } from "@/features/services/workspace/layout/ServiceWorkspacePageShell";
import {
useParams
} from "react-router-dom";
export function ServiceSoftwareChangePage({
  admin = false,
  versionOnly = false,
}: {
  admin?: boolean;
  versionOnly?: boolean;
}) {
  const { id = "" } = useParams();
  if (versionOnly && !admin)
    return (
      <ServiceWorkspacePageShell id={id} section="software">
        <SoftwareChangeForm versionOnly />
      </ServiceWorkspacePageShell>
    );
  return admin ? (
    <SoftwareChangeForm admin versionOnly={versionOnly} />
  ) : (
    <ServiceSettingsShell id={id} section="software">
      <SoftwareChangeForm />
    </ServiceSettingsShell>
  );
}
