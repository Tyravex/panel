import { environmentFileApi } from "../environment/api/environmentFileApi";
import { loadEnvironmentFile } from "../environment/api/loadEnvironmentFile";
import { api } from "@/shared/api/client";
import type {
  ServiceEnvironmentFormApi,
  EnvironmentFormMetadata,
} from "../environment/types";

const file = environmentFileApi();
export const ownerServiceEnvironmentApi: ServiceEnvironmentFormApi = {
  file,
  async load(id) {
    const metadata = (
      await api.get<EnvironmentFormMetadata>(
        `/services/${encodeURIComponent(id)}/environment`,
      )
    ).data;
    return loadEnvironmentFile(id, metadata, file);
  },
  async save(id, values) {
    return (
      await api.patch(`/services/${encodeURIComponent(id)}/environment`, values)
    ).data;
  },
};
