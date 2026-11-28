import { api } from "@/shared/api/client";

import type {
  NodeCredentials,
  NodeRecord,
  UpdateNodeRequest,
  NodeServicesPage,
} from "@shared/types";
export type {
  NodeCredentials,
  NodeRecord,
  NodeStatus,
  UpdateNodeRequest,
} from "@shared/types";

export const nodesApi = {
  async services(
    id: string,
    params: { page: number; search?: string; status?: string },
    signal?: AbortSignal,
  ): Promise<NodeServicesPage> {
    return (
      await api.get<NodeServicesPage>(
        `/nodes/${encodeURIComponent(id)}/services`,
        { signal, params },
      )
    ).data;
  },
  async capabilities(
    id: string,
    signal?: AbortSignal,
  ): Promise<{ connected: boolean; capabilities: string[] }> {
    return (
      await api.get(`/nodes/${encodeURIComponent(id)}/capabilities`, { signal })
    ).data;
  },
  async list(signal?: AbortSignal): Promise<NodeRecord[]> {
    const response = await api.get<NodeRecord[]>("/nodes", {
      signal,
    });

    return response.data;
  },

  async create(
    name: string,
    assignment?: {
      regionId?: string;
      locationId?: string;
      manualAllocationEnabled?: boolean;
      automaticAllocationEnabled?: boolean;
    },
  ): Promise<NodeCredentials> {
    const response = await api.post<NodeCredentials>("/nodes", {
      name,
      ...(assignment?.regionId ? { regionId: assignment.regionId } : {}),
      ...(assignment?.locationId ? { locationId: assignment.locationId } : {}),
      ...(assignment?.manualAllocationEnabled !== undefined
        ? { manualAllocationEnabled: assignment.manualAllocationEnabled }
        : {}),
      ...(assignment?.automaticAllocationEnabled !== undefined
        ? { automaticAllocationEnabled: assignment.automaticAllocationEnabled }
        : {}),
    });

    return response.data;
  },

  async getById(id: string, signal?: AbortSignal): Promise<NodeRecord> {
    const response = await api.get<NodeRecord>(
      `/nodes/${encodeURIComponent(id)}`,
      { signal },
    );

    return response.data;
  },

  async update(id: string, payload: UpdateNodeRequest): Promise<NodeRecord> {
    const response = await api.patch<NodeRecord>(
      `/nodes/${encodeURIComponent(id)}`,
      payload,
    );

    return response.data;
  },
  async delete(id: string): Promise<void> {
    await api.delete(`/nodes/${encodeURIComponent(id)}`);
  },

  async rotateToken(id: string): Promise<NodeCredentials> {
    const response = await api.post<NodeCredentials>(
      `/nodes/${encodeURIComponent(id)}/rotate-token`,
    );

    return response.data;
  },
};
