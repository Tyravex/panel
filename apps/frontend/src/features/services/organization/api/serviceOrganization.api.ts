import type {
  SaveServiceOrganizationInput,
  ServiceOrganizationSnapshot,
} from "@shared/types";
import { api } from "@/shared/api/client";
export const serviceOrganizationApi = {
  async get(signal?: AbortSignal): Promise<ServiceOrganizationSnapshot> {
    return (
      await api.get<ServiceOrganizationSnapshot>("/user/service-organization", {
        signal,
      })
    ).data;
  },
  async save(
    input: SaveServiceOrganizationInput,
  ): Promise<ServiceOrganizationSnapshot> {
    return (
      await api.put<ServiceOrganizationSnapshot>(
        "/user/service-organization",
        input,
      )
    ).data;
  },
};
