import { meApi } from "../api/auth.api";
import { useAuthStore } from "@/shared/session/model/auth.store";
import { useUser } from "@/shared/store/user";

let pending: {
  userId: number;
  version: number;
  request: Promise<void>;
} | null = null;

/** Refresh capabilities without allowing a late response to restore a different session. */
export function refreshCurrentUser(): Promise<void> {
  const snapshot = useAuthStore.getState();
  const userId = snapshot.user?.id;
  if (!userId) return Promise.resolve();
  const version = snapshot.sessionVersion;
  if (pending?.userId === userId && pending.version === version)
    return pending.request;
  const request = meApi()
    .then(({ data }) => {
      const current = useAuthStore.getState();
      if (
        current.sessionVersion !== version ||
        current.user?.id !== userId ||
        data.id !== userId
      )
        return;
      current.setUser(data);
      useUser.getState().setUser(data);
    })
    .finally(() => {
      if (pending?.request === request) pending = null;
    });
  pending = { userId, version, request };
  return request;
}
