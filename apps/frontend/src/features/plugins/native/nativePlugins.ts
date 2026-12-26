import { api } from "@/shared/api/client";
import type {
  NativePluginInventoryEntry,
  NativePluginInstallOptions,
  NativePluginUpgradeOptions,
} from "@shared/types";
export { isNativePlugin } from "./nativePluginIds";

export const nativePluginsApi = {
  async catalog({ signal }: { signal?: AbortSignal } = {}) {
    return (
      await api.get<NativePluginInventoryEntry[]>("/admin/local-plugins", {
        signal,
      })
    ).data;
  },
  async install(
    id: string,
    confirmation: string,
    options: NativePluginInstallOptions = {},
  ) {
    return (
      await api.post(`/admin/local-plugins/${encodeURIComponent(id)}/install`, {
        confirmation,
        ...options,
      })
    ).data;
  },
  async upgrade(
    id: string,
    confirmation: string,
    options: NativePluginUpgradeOptions = {},
  ) {
    return (
      await api.post(`/admin/local-plugins/${encodeURIComponent(id)}/upgrade`, {
        confirmation,
        ...options,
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
