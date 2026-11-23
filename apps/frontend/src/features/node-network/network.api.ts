import { api } from "@/shared/api/client";
import type {
  NodeNetworkView,
  NodePortPoolInput,
  ServiceNetworkView,
  NetworkProtocol,
} from "@shared/types";
export const networkApi = {
  get: async (id: string, signal?: AbortSignal) =>
    (await api.get<NodeNetworkView>(`/admin/nodes/${id}/network`, { signal }))
      .data,
  host: (id: string, connectionHost: string | null) =>
    api.patch(`/admin/nodes/${id}/network/connection`, { connectionHost }),
  pool: (id: string, input: NodePortPoolInput) =>
    api.post(`/admin/nodes/${id}/network/pools`, input),
  toggle: (id: string, poolId: string, isEnabled: boolean) =>
    api.patch(`/admin/nodes/${id}/network/pools/${poolId}`, { isEnabled }),
  removePool: (id: string, poolId: string) =>
    api.delete(`/admin/nodes/${id}/network/pools/${poolId}`),
  reserve: (
    id: string,
    input: {
      serviceId: string;
      port: number;
      protocol: NetworkProtocol;
      label: string;
    },
  ) => api.post(`/admin/nodes/${id}/network/reservations`, input),
  release: (id: string, reservationId: string) =>
    api.delete(`/admin/nodes/${id}/network/reservations/${reservationId}`),
  service: async (id: string, admin: boolean, signal?: AbortSignal) =>
    (
      await api.get<ServiceNetworkView>(
        `${admin ? "/admin" : ""}/services/${id}/network`,
        { signal },
      )
    ).data,
};
