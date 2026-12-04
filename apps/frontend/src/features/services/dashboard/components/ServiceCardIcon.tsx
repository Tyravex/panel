import type { MinecraftServerIcon } from "@shared/types";
import { useServiceCardsArtwork } from "@/features/artwork/hooks/useServiceCardsArtwork";
import { ServiceIdentityIcon } from "../../identity/ServiceIdentityIcon";
import type { WorkspaceProfile } from "../../workspace/profiles/workspaceProfiles";
import { useServicePermission } from "../../access/ServiceAccessContext";

export function ServiceCardIcon({
  id,
  profile,
  minecraftIcon,
  installed = true,
  running,
}: {
  id: string;
  profile: WorkspaceProfile;
  running?: boolean;
  minecraftIcon?: MinecraftServerIcon | null;
  installed?: boolean;
}) {
  const canView = useServicePermission("service:appearance:view");
  const artwork = useServiceCardsArtwork().data?.[id]?.effective;
  return (
    <ServiceIdentityIcon
      id={id}
      installed={installed}
      running={running}
      profile={profile}
      assetId={canView ? artwork?.iconAssetId : undefined}
      minecraftIcon={canView ? minecraftIcon : undefined}
      className="size-14 rounded-2xl bg-slate-950/75 shadow-lg backdrop-blur-sm"
    />
  );
}
