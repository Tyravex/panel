import type { QueryClient } from "@tanstack/react-query";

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
