import type { ReactNode } from "react";
import type { MinecraftServerIcon } from "@shared/types";
import { useMinecraftRead } from "../hooks/useMinecraftTools";
import { MinecraftIconImage } from "./MinecraftIconImage";

export function MinecraftHeaderIcon({
  id,
  fallback = null,
}: {
  id: string;
  fallback?: ReactNode;
}) {
  const query = useMinecraftRead<MinecraftServerIcon>(id, "icon");
  return <MinecraftIconImage icon={query.data} fallback={fallback} />;
}
