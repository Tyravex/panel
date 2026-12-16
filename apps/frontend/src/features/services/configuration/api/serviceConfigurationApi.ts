import type {
  OwnerServiceConfiguration,
  OwnerConfigurationInput,
  ServiceEggOption,
} from "@shared/types";
export type {
  OwnerServiceConfiguration,
  OwnerConfigurationInput,
} from "@shared/types";

import { api } from "@/shared/api/client";

export const serviceConfigurationApi = {
  async eggs(
    signal?: AbortSignal,
    serviceId?: string,
  ): Promise<ServiceEggOption[]> {
    return (
      await api.get("/services/available-eggs", {
        signal,
        params: { serviceId },
      })
    ).data;
  },
  async get(
    id: string,
    signal?: AbortSignal,
    scope?: "software",
  ): Promise<OwnerServiceConfiguration> {
    return (
      await api.get(
        `/services/${encodeURIComponent(id)}/configuration${scope === "software" ? "/software" : ""}`,
        {
          signal,
        },
      )
    ).data;
  },
  async update(
    id: string,
    input: OwnerConfigurationInput,
  ): Promise<OwnerServiceConfiguration> {
    return (
      await api.patch(
        `/services/${encodeURIComponent(id)}/configuration`,
        input,
      )
    ).data;
  },
};
