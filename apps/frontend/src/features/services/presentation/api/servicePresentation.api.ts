import type {
  ServicePresentationInput,
  ServicePresentationResult,
} from "@shared/types";
import { api } from "@/shared/api/client";
const base = (id: string, admin = false) =>
  `${admin ? "/admin" : ""}/services/${encodeURIComponent(id)}/presentation`;
export const servicePresentationApi = {
  async get(
    id: string,
    admin = false,
    signal?: AbortSignal,
  ): Promise<ServicePresentationResult> {
    return (await api.get(base(id, admin), { signal })).data;
  },
  async save(
    id: string,
    input: ServicePresentationInput,
    admin = false,
  ): Promise<ServicePresentationResult> {
    return (await api.patch(base(id, admin), input)).data;
  },
};
