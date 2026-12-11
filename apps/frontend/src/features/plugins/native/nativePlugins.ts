import { api } from "@/shared/api/client";
export { isNativePlugin } from "./nativePluginIds";

export const nativePluginsApi = {
  async catalog() {
    return (await api.get<{manifest: import("@shared/types").FunctionalPluginManifest;source:"BUNDLED";installed:{status:string;version:string}|null}[]>("/admin/local-plugins")).data;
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
