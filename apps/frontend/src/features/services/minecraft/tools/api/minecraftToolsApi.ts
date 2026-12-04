import { api } from "@/shared/api/client";
import type {
  MinecraftToolInput,
  MinecraftToolsAvailability,
} from "@shared/types";
const base = (id: string, admin = false) =>
  `${admin ? "/admin" : ""}/services/${encodeURIComponent(id)}/minecraft-tools`;
export const minecraftToolsApi = {
  download: (id: string, operationId: string, admin = false) => {
    const anchor = document.createElement("a");
    anchor.href = api.getUri({
      url: `${base(id, admin)}/exports/${encodeURIComponent(operationId)}`,
    });
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    anchor.click();
  },
  availability: async (id: string, admin = false) =>
    (await api.get<MinecraftToolsAvailability>(base(id, admin))).data,
  read: async <T>(
    id: string,
    view: string,
    signal?: AbortSignal,
    admin = false,
  ) =>
    (await api.get<T>(`${base(id, admin)}/${view}`, { signal, timeout: 45000 }))
      .data,
  write: async <T = Record<string, unknown>>(
    id: string,
    operation: string,
    input: MinecraftToolInput,
    admin = false,
  ) =>
    (
      await api.post<T>(`${base(id, admin)}/${operation}`, input, {
        timeout: 180000,
      })
    ).data,
};
