import { api } from "@/shared/api/client";
import type {
  ServiceSoftwareView,
  PreviewSoftwareChange,
  SoftwareChangePreview,
  SoftwareOperationSummary,
  MinecraftVersion,
} from "@shared/types";
const base = (id: string, admin = false) =>
  `${admin ? "/admin" : ""}/services/${encodeURIComponent(id)}/software`;
export const softwareApi = {
  versions: async (
    id: string,
    engine: string,
    signal?: AbortSignal,
    admin = false,
  ) =>
    (
      await api.get<MinecraftVersion[]>(`${base(id, admin)}/versions`, {
        signal,
        params: { engine },
      })
    ).data,
  get: async (id: string, signal?: AbortSignal, admin = false) =>
    (await api.get<ServiceSoftwareView>(base(id, admin), { signal })).data,
  preview: async (id: string, input: PreviewSoftwareChange, admin = false) =>
    (
      await api.post<SoftwareChangePreview>(
        `${base(id, admin)}/preview`,
        input,
        {
          timeout: 60000,
        },
      )
    ).data,
  apply: async (
    id: string,
    planId: string,
    confirmation: string,
    admin = false,
    reset = false,
  ) =>
    (
      await api.post<SoftwareOperationSummary>(
        `${base(id, admin)}/${admin && reset ? "reset" : "apply"}`,
        { planId, confirmation },
        { timeout: 950000 },
      )
    ).data,
  detect: async (id: string, admin = false) =>
    (
      await api.post<ServiceSoftwareView>(
        `${base(id, admin)}/detect`,
        {},
        { timeout: 30000 },
      )
    ).data,
};
