import type { BotIdentityMetadata } from "@shared/types";
import type { QueryClient } from "@tanstack/react-query";

const MAX_AGE_MS = 15 * 60_000;
export function identityRequestUnavailable(error: unknown): boolean {
  if (!error || typeof error !== "object" || !("response" in error))
    return false;
  const response = error.response;
  return (
    !!response &&
    typeof response === "object" &&
    "status" in response &&
    [401, 403, 404, 405, 410, 501].includes(Number(response.status))
  );
}
export function botIdentityPollInterval(
  data: BotIdentityMetadata | undefined,
  error: unknown,
): number | false {
  if (identityRequestUnavailable(error)) return false;
  if (error) return 30_000;
  return data?.refreshing || data?.status === "PENDING"
    ? 2000
    : data?.stale
      ? 30_000
      : 5 * 60_000;
}
export function botIdentityDeadline(
  data: BotIdentityMetadata | undefined,
  updatedAt: number,
): number {
  if (!data?.avatarVersion) return 0;
  const observed = data.observedAt ? Date.parse(data.observedAt) : NaN;
  return (
    (Number.isFinite(observed) ? Math.min(observed, updatedAt) : updatedAt) +
    MAX_AGE_MS
  );
}
export function visibleBotIdentity(
  data: BotIdentityMetadata | undefined,
  error: unknown,
  updatedAt: number,
  now: number,
): BotIdentityMetadata | undefined {
  if (identityRequestUnavailable(error)) return undefined;
  const deadline = botIdentityDeadline(data, updatedAt);
  if (deadline && now >= deadline)
    return { status: "REMOTE_UNAVAILABLE", avatarVersion: null };
  return data;
}
/** Reset both metadata and blob state after a credential or source-file mutation. */
export async function invalidateBotIdentityQueries(
  client: QueryClient,
  serviceId: string,
): Promise<void> {
  const filter = {
    predicate: (query: { queryKey: readonly unknown[] }) =>
      ["bot-identity", "bot-avatar"].includes(String(query.queryKey[0])) &&
      query.queryKey[3] === serviceId,
  };
  await client.cancelQueries(filter);
  await client.resetQueries(filter);
}
