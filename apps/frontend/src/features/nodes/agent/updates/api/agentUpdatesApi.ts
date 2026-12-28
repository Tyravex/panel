import { api } from "@/shared/api/client";
import type { AgentUpdatePlan, NodeAgentUpdates } from "@shared/types";
const path = (id: string) => `/nodes/${encodeURIComponent(id)}/agent-updates`;
export const agentUpdatesApi = {
  async get(id: string, signal?: AbortSignal): Promise<NodeAgentUpdates> {
    return (await api.get(path(id), { signal, timeout: 15000 })).data;
  },
  async check(id: string): Promise<NodeAgentUpdates> {
    return (await api.post(`${path(id)}/check`, {}, { timeout: 15000 })).data;
  },
  async settings(
    id: string,
    settings: Pick<
      NodeAgentUpdates,
      "channel" | "automaticChecks" | "notifyUpdates"
    >,
  ) {
    return (await api.patch(`${path(id)}/settings`, settings)).data;
  },
  async plan(id: string): Promise<AgentUpdatePlan> {
    return (await api.post(`${path(id)}/plan`, {}, { timeout: 15000 })).data;
  },
  async install(id: string, token: string, confirmationPassword: string) {
    return (
      await api.post(
        `${path(id)}/install`,
        { token, confirmationPassword },
        { timeout: 15000 },
      )
    ).data;
  },
};
