import { api } from "@/shared/api/client";
import type { EggApplicationCatalog } from "@shared/types";

export const applicationCatalogApi = {
  async get(signal?: AbortSignal): Promise<EggApplicationCatalog> {
    return (await api.get("/eggs/applications", { signal })).data;
  },
};
