import { useAuthStore } from "@/shared/session/model/auth.store";
import { useUser } from "@/shared/store/user";
export function expireSession() {
  useAuthStore.getState().expireSession();
  useUser.getState().setUser(null);
  try {
    localStorage.removeItem("token");
    localStorage.removeItem("access_token");
  } catch {
    /* Invalidation also works without storage. */
  }
}
