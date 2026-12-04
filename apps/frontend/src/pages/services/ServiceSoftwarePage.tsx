import { useParams } from "react-router-dom";
import { ServiceSettingsShell } from "@/features/services/settings/ServiceSettingsShell";
import { ServiceWorkspacePageShell } from "@/features/services/workspace/layout/ServiceWorkspacePageShell";
import { ServiceSoftwareOverview } from "@/features/services/software/components/ServiceSoftwareOverview";
export function ServiceSoftwarePage({
  admin = false,
  versionOnly = false,
}: {
  admin?: boolean;
  versionOnly?: boolean;
}) {
  const { id = "" } = useParams();
  if (admin) return <ServiceSoftwareOverview admin versionOnly={versionOnly} />;
  if (versionOnly)
    return (
      <ServiceWorkspacePageShell id={id} section="software">
        <ServiceSoftwareOverview versionOnly />
      </ServiceWorkspacePageShell>
    );
  return (
    <ServiceSettingsShell id={id} section="software">
      <ServiceSoftwareOverview />
    </ServiceSettingsShell>
  );
}
