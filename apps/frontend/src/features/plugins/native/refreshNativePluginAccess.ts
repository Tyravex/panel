import { refreshCurrentUser } from "@/features/auth/model/refreshCurrentUser";
import { isNativePlugin } from "./nativePluginIds";
import { notifyPluginsChanged } from "../sdk/registry";
export async function refreshNativePluginAccess(id: string) {
  if (!isNativePlugin(id)) return;
  try {
    await refreshCurrentUser();
  } finally {
    notifyPluginsChanged();
  }
}
