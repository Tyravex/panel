import { useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ServiceSettingsShell } from "@/features/services/settings/ServiceSettingsShell";
import { OwnerServiceEnvironmentEditor } from "@/features/services/configuration/components/OwnerServiceEnvironmentEditor";
import { invalidateBotIdentityQueries } from "@/features/services/identity/hooks/botIdentityQueryPolicy";
import { useContext } from "react";
import { ServiceAccessContext } from "@/entities/service/model/ServiceAccessContext";
import { DedicatedGameConfiguration } from "@/features/services/games/components/DedicatedGameConfiguration";

export function ServiceEnvironmentPage() {
  const { id = "" } = useParams();
  const client = useQueryClient();
  const service = useContext(ServiceAccessContext);
  const game = [
    "tyravex.hytale.vanilla",
    "tyravex.sevendaystodie.vanilla",
  ].includes(service?.egg?.key ?? "");
  const saved = () =>
    Promise.allSettled([
      client.invalidateQueries({
        queryKey: ["service-installation-readiness"],
      }),
      invalidateBotIdentityQueries(client, id),
    ]);
  return (
    <ServiceSettingsShell id={id} section="environment">
      {game ? (
        <DedicatedGameConfiguration
          serviceId={id}
          name={service!.name}
          hytale={service!.egg!.key === "tyravex.hytale.vanilla"}
          disabled={false}
          onSaved={saved}
        />
      ) : (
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
      )}
    </ServiceSettingsShell>
  );
}
