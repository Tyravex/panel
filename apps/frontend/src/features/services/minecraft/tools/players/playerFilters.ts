import type { MinecraftPlayer } from "@shared/types";

export const playerFilters = [
  "all",
  "online",
  "known",
  "whitelist",
  "banned",
  "op",
] as const;
export type PlayerFilter = (typeof playerFilters)[number];
export function filterPlayers(
  players: MinecraftPlayer[],
  filter: PlayerFilter,
  search: string,
) {
  const query = search.trim().toLowerCase();
  return players.filter(
    (player) =>
      `${player.name} ${player.uuid ?? ""}`.toLowerCase().includes(query) &&
      (filter === "all" ||
        (filter === "online"
          ? player.online === true
          : filter === "known"
            ? !!player.uuid
            : filter === "whitelist"
              ? player.whitelisted
              : filter === "banned"
                ? player.banned
                : player.operator)),
  );
}
