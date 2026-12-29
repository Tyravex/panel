import { api } from "@/shared/api/client";
import type {
  DedicatedGameConfiguration,
  HytaleAuthorizationPurpose,
  HytaleAuthorizationStatus,
} from "@shared/types";
const root = (id: string) => `/services/${encodeURIComponent(id)}`;
export const gameConfigurationApi = {
  async configuration(
    id: string,
    signal?: AbortSignal,
  ): Promise<DedicatedGameConfiguration> {
    return (await api.get(`${root(id)}/game/configuration`, { signal })).data;
  },
  async authorization(
    id: string,
    signal?: AbortSignal,
  ): Promise<HytaleAuthorizationStatus[]> {
    return (await api.get(`${root(id)}/hytale/authorization`, { signal })).data;
  },
  async begin(id: string, purpose: HytaleAuthorizationPurpose) {
    return (await api.post(`${root(id)}/hytale/authorization/${purpose}/begin`))
      .data;
  },
  async poll(
    id: string,
    purpose: HytaleAuthorizationPurpose,
    signal?: AbortSignal,
  ) {
    return (
      await api.post(
        `${root(id)}/hytale/authorization/${purpose}/poll`,
        undefined,
        { signal },
      )
    ).data;
  },
  async disconnect(id: string, purpose: HytaleAuthorizationPurpose) {
    return (await api.delete(`${root(id)}/hytale/authorization/${purpose}`))
      .data;
  },
  async selectProfile(id: string, uuid: string) {
    return (
      await api.post(`${root(id)}/hytale/authorization/server/profile`, {
        uuid,
      })
    ).data;
  },
};
