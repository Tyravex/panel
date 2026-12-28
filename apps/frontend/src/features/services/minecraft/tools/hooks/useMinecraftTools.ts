import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { minecraftToolsApi } from "../api/minecraftToolsApi";
import { useServicePermission } from "../../../access/ServiceAccessContext";
import type { ServicePermission } from "@shared/types";

const readPermissions: Readonly<Record<string, ServicePermission>> = {
  status: "service:minecraft:players:view",
  players: "service:minecraft:players:view",
  worlds: "service:minecraft:worlds:view",
  config: "service:minecraft:configuration:view",
  icon: "service:appearance:view",
  diagnostics: "service:minecraft:diagnostics:view",
  extensions: "service:minecraft:extensions:view",
};
export function useMinecraftRead<T>(
  id: string,
  view: string,
  enabled = true,
  admin = false,
  poll = false,
) {
  const userId = useAuthStore((s) => s.user?.id),
    session = useAuthStore((s) => s.sessionVersion);
  const permitted = useServicePermission(
    readPermissions[view] ?? "service:view",
  );
  const allowed = !!readPermissions[view] && (admin || permitted);
  return useQuery({
    queryKey: ["minecraft-tools", id, userId, session, admin, view, allowed],
    queryFn: ({ signal }) => minecraftToolsApi.read<T>(id, view, signal, admin),
    enabled: enabled && userId !== undefined && allowed,
    retry: false,
    staleTime: 5000,
    refetchInterval: poll ? 15000 : false,
    refetchIntervalInBackground: false,
  });
}
export function useMinecraftAvailability(id: string, admin = false) {
  const userId = useAuthStore((s) => s.user?.id),
    session = useAuthStore((s) => s.sessionVersion);
  const players = useServicePermission("service:minecraft:players:view"),
    worlds = useServicePermission("service:minecraft:worlds:view"),
    configuration = useServicePermission(
      "service:minecraft:configuration:view",
    ),
    diagnostics = useServicePermission("service:minecraft:diagnostics:view"),
    extensions = useServicePermission("service:minecraft:extensions:view"),
    appearance = useServicePermission("service:appearance:view");
  const allowed =
    admin ||
    players ||
    worlds ||
    configuration ||
    diagnostics ||
    extensions ||
    appearance;
  const manage = useServicePermission("service:minecraft:manage"),
    moderate = useServicePermission("service:minecraft:moderate"),
    op = useServicePermission("service:minecraft:op"),
    removeWorld = useServicePermission("service:minecraft:worlds:delete"),
    teleport = useServicePermission("service:minecraft:teleport"),
    gameplay = useServicePermission("service:minecraft:gameplay"),
    give = useServicePermission("service:minecraft:give");
  return useQuery({
    queryKey: [
      "minecraft-tools",
      id,
      userId,
      session,
      admin,
      "availability",
      allowed,
    ],
    queryFn: () => minecraftToolsApi.availability(id, admin),
    select: (data) => ({
      ...data,
      canManage: data.canManage && (admin || manage),
      canModerate: data.canModerate && (admin || moderate),
      canOp: data.canOp && (admin || op),
      canDeleteWorld: data.canDeleteWorld && (admin || removeWorld),
      canTeleport: data.canTeleport && (admin || teleport),
      canGameplay: data.canGameplay && (admin || gameplay),
      canGive: data.canGive && (admin || give),
    }),
    enabled: userId !== undefined && allowed,
    retry: false,
    staleTime: 15000,
    refetchInterval: 15000,
    refetchIntervalInBackground: false,
  });
}
export function useRefreshMinecraft(id: string) {
  const client = useQueryClient();
  return async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ["minecraft-tools", id] }),
      client.invalidateQueries({ queryKey: ["service-runtime", id] }),
      client.invalidateQueries({ queryKey: ["service-backups", id] }),
    ]);
  };
}
