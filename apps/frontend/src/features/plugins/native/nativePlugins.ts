import { api } from "@/shared/api/client";
import {
  PLUGIN_READ_TIMEOUT,
  PLUGIN_MUTATION_TIMEOUT,
} from "../api/requestTimeouts";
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
        timeout: PLUGIN_READ_TIMEOUT,
      })
    ).data;
  },
  async install(
    id: string,
    confirmation: string,
    options: NativePluginInstallOptions = {},
  ) {
    return (
      await api.post(
        `/admin/local-plugins/${encodeURIComponent(id)}/install`,
        {
          confirmation,
          ...options,
        },
        { timeout: PLUGIN_MUTATION_TIMEOUT },
      )
    ).data;
  },
  async upgrade(
    id: string,
    confirmation: string,
    options: NativePluginUpgradeOptions = {},
  ) {
    return (
      await api.post(
        `/admin/local-plugins/${encodeURIComponent(id)}/upgrade`,
        {
          confirmation,
          ...options,
        },
        { timeout: PLUGIN_MUTATION_TIMEOUT },
      )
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
