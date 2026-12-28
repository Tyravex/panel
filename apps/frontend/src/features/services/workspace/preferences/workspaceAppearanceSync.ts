import { api } from "@/shared/api/client";
import { useAuthStore } from "@/shared/session/model/auth.store";
import type { ServiceAppearancePreferences as WorkspacePreferences } from "@shared/types";

const pending = new Map<string, Promise<unknown>>();
const queues = new Map<string, Promise<unknown>>();
export function appearanceSessionCurrent(id: number, session: number) {
  const state = useAuthStore.getState();
  return state.user?.id === id && state.sessionVersion === session;
}
export function loadWorkspaceAppearance(
  id: number,
  session: number,
  revision = 0,
) {
  const key = `${id}:${session}:${revision}`;
  let request = pending.get(key);
  if (!request) {
    request = api
      .get("/user/service-appearance",{timeout:15000})
      .then((response) => response.data?.preferences ?? null)
      .finally(() => pending.delete(key));
    pending.set(key, request);
  }
  return request;
}
export function saveWorkspaceAppearance(
  id: number,
  session: number,
  preferences: WorkspacePreferences,
) {
  const key = `${id}:${session}`;
  const previous = queues.get(key) ?? Promise.resolve();
  const request = previous
    .catch(() => {})
    .then(async () => {
      if (!appearanceSessionCurrent(id, session))
        throw new Error("APPEARANCE_SESSION_CHANGED");
      await api.patch("/user/service-appearance", preferences,{timeout:15000});
      if (!appearanceSessionCurrent(id, session))
        throw new Error("APPEARANCE_SESSION_CHANGED");
    });
  queues.set(key, request);
  void request
    .finally(() => {
      if (queues.get(key) === request) queues.delete(key);
    })
    .catch(() => {});
  return request;
}
