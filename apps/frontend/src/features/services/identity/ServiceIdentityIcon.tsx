import { useState } from "react";
import type { MinecraftServerIcon } from "@shared/types";
import { artworkUrl } from "@/features/artwork/artwork.api";
import { MinecraftHeaderIcon } from "../minecraft/tools/presentation/MinecraftHeaderIcon";
import { MinecraftIconImage } from "../minecraft/tools/presentation/MinecraftIconImage";
import { BotAvatar } from "../workspace/components/BotAvatar";
import type { WorkspaceProfile } from "../workspace/profiles/workspaceProfiles";

export function ServiceIdentityIcon({
  id,
  profile,
  assetId,
  minecraftIcon,
  loadMinecraft = false,
  installed = true,
  running,
  className = "size-14 rounded-2xl",
  iconSize = 25,
}: {
  id: string;
  profile: WorkspaceProfile;
  assetId?: string | null;
  minecraftIcon?: MinecraftServerIcon | null;
  loadMinecraft?: boolean;
  installed?: boolean;
  running?: boolean;
  className?: string;
  iconSize?: number;
}) {
  const Icon = profile.icon,
    [failed, setFailed] = useState("");
  const fallback =
    assetId && failed !== assetId ? (
      <img
        src={artworkUrl(assetId)}
        alt=""
        onError={() => setFailed(assetId)}
        className="size-full object-contain"
      />
    ) : (
      <Icon size={iconSize} aria-hidden="true" />
    );
  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden border ${profile.color} ${className}`}
    >
      {profile.id === "minecraft" && installed ? (
        loadMinecraft ? (
          <MinecraftHeaderIcon id={id} fallback={fallback} />
        ) : (
          <MinecraftIconImage icon={minecraftIcon} fallback={fallback} />
        )
      ) : (
        fallback
      )}
      {installed && ["discord", "telegram"].includes(profile.id) && (
        <BotAvatar serviceId={id} running={running} />
      )}
    </span>
  );
}
