import { api } from "@/shared/api/client";
import type { AgentUpdateInventory } from "@shared/types";
export async function getAgentInventory(
  page: number,
  search: string,
  signal?: AbortSignal,
) {
  return (
    await api.get<AgentUpdateInventory>("/node-agent-updates", {
      params: { page, search },
      signal,
    })
  ).data;
}
