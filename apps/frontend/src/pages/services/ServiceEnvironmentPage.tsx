import { useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ServiceSettingsShell } from "@/features/services/settings/ServiceSettingsShell";
import { OwnerServiceEnvironmentEditor } from "@/features/services/configuration/components/OwnerServiceEnvironmentEditor";
import { invalidateBotIdentityQueries } from "@/features/services/identity/hooks/botIdentityQueryPolicy";

export function ServiceEnvironmentPage() {
  const { id = "" } = useParams();
  const client = useQueryClient();
  return (
    <ServiceSettingsShell id={id} section="environment">
      <OwnerServiceEnvironmentEditor
        serviceId={id}
        disabled={false}
        onSaved={() =>
          Promise.allSettled([
            client.invalidateQueries({
              queryKey: ["service-installation-readiness"],
            }),
            invalidateBotIdentityQueries(client, id),
          ])
        }
      />
    </ServiceSettingsShell>
  );
}
