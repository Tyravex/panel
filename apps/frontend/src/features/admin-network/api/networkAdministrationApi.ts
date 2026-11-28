import { api } from "@/shared/api/client";
import type {
  AdminNetworkNode,
  AdminNetworkPool,
  NetworkPage,
} from "@shared/types";

export const networkAdministrationApi = {
  nodes: async (params: Record<string, string>, signal?: AbortSignal) =>
    (
      await api.get<NetworkPage<AdminNetworkNode>>("/admin/network/nodes", {
        params,
        signal,
      })
    ).data,
  pools: async (params: Record<string, string>, signal?: AbortSignal) =>
    (
      await api.get<NetworkPage<AdminNetworkPool>>("/admin/network/pools", {
        params,
        signal,
      })
    ).data,
};
