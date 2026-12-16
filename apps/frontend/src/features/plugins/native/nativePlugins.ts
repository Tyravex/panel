import { api } from "@/shared/api/client";
import type { NativePluginInventoryEntry } from "@shared/types";
export { isNativePlugin } from "./nativePluginIds";

export const nativePluginsApi = {
  async catalog({ signal }: { signal?: AbortSignal } = {}) {
    return (
      await api.get<NativePluginInventoryEntry[]>("/admin/local-plugins", {
        signal,
      })
    ).data;
  },
  async install(id: string, confirmation: string) {
    return (
      await api.post(`/admin/local-plugins/${encodeURIComponent(id)}/install`, {
        confirmation,
      })
    ).data;
  },
  async upgrade(id: string, confirmation: string) {
    return (
      await api.post(`/admin/local-plugins/${encodeURIComponent(id)}/upgrade`, {
        confirmation,
      })
    ).data;
  },
  async uninstall(id: string, confirmation: string, deleteData = false) {
    return (
      await api.post(
        `/admin/local-plugins/${encodeURIComponent(id)}/uninstall`,
        { confirmation, deleteData },
      )
    ).data;
  },
};
