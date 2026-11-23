import { api } from "@/shared/api/client";
import type { SessionIdlePolicy } from '@shared/types';
export type { SessionIdlePolicy } from '@shared/types';
export const sessionIdleKey = (id: number | undefined, version: number) => [
  "session-idle",
  id,
  version,
];
export function mergeSessionIdle(
  current: SessionIdlePolicy | undefined,
  next: SessionIdlePolicy,
) {
  return current &&
    Date.parse(current.lastActivityAt) > Date.parse(next.lastActivityAt)
    ? current
    : next;
}
export const loadSessionIdle = async (
  signal?: AbortSignal,
  previous?: () => SessionIdlePolicy | undefined,
) => {
  const response = await api.get<SessionIdlePolicy>("/user/session-timeout", {
    signal,
  });
  return mergeSessionIdle(previous?.(), response.data);
};
export const saveSessionIdle = async (minutes: number | null) =>
  (await api.patch<SessionIdlePolicy>("/user/session-timeout", { minutes }))
    .data;
export const touchSessionIdle = async () =>
  (
    await api.post<SessionIdlePolicy>("/auth/activity", undefined, {
      timeout: 10000,
    })
  ).data;
export function sessionIdleDeadline(
  policy: SessionIdlePolicy,
  receivedAt = Date.now(),
) {
  return policy.minutes === null
    ? null
    : Date.parse(policy.lastActivityAt) +
        policy.minutes * 60000 +
        receivedAt -
        Date.parse(policy.serverTime);
}
export const sessionIdleChanged = "tyravex-session-idle-changed";
