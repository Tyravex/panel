import type { ProjectSourceType } from "../../files/ProjectSourcePicker";
import { api } from "@/shared/api/client";
import type { ServiceEggOption } from "../../api/adminServicesApi";
import type { EggCatalogOptions } from "@shared/types";

export interface OwnerServiceConfiguration {
  description?: string | null;
  access?: import("@shared/types").ServiceAccessSummary;
  id: string;
  name: string;
  installStatus: string;
  updatedAt: string;
  editable: boolean;
  dockerImage?: string | null;
  category: { key: string; name: string };
  node?: { id: string; name: string } | null;
  memoryMb?: number | null;
  cpuPercent?: number | null;
  diskMb?: number | null;
  egg?: {
    id: string;
    key: string;
    name: string;
    version: string;
    catalog: EggCatalogOptions | null;
  } | null;
  eggConfiguration?: {
    sourceType?: ProjectSourceType;
    profileId: string | null;
    runtimeVersion: string | null;
    projectRepositoryUrl: string | null;
    projectRef: string | null;
    projectCommit: string | null;
    projectSubdirectory: string | null;
  } | null;
}
export interface OwnerConfigurationInput {
  expectedUpdatedAt: string;
  sourceType?: ProjectSourceType;
  eggId?: string;
  profileId?: string;
  runtimeVersion?: string;
  projectRepositoryUrl?: string;
  projectRef?: string;
  projectSubdirectory?: string;
}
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
