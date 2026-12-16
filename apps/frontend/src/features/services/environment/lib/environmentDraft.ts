import type { EnvironmentFormMetadata, EnvironmentVariable } from "../types";
import { environmentKeyEditable } from "../environmentKeys";

// An absent key leaves its saved secret unchanged; null explicitly requests deletion.
export type EnvironmentDraft = Record<string, string | null>;
export function environmentVariables(
  metadata: EnvironmentFormMetadata | null,
  fallback: EnvironmentVariable[],
  custom: string[],
) {
  const base = metadata?.variables ?? fallback;
  // Saved secrets may have names but no returned values; include file-only and newly added variables too.
  const names = new Set([
    ...base.map((v) => v.name),
    ...custom,
    ...(metadata?.stored ?? metadata?.configured ?? []),
    ...Object.keys(metadata?.fileValues ?? {}),
  ]);
  return [...names].map(
    (name) =>
      base.find((v) => v.name === name) ?? {
        name,
        required: false,
        secret: true,
        origin: "custom" as const,
      },
  );
}
export function storedEnvironmentKeys(
  metadata: EnvironmentFormMetadata | null,
) {
  return metadata?.stored ?? metadata?.configured ?? [];
}
export function environmentDraftError(
  metadata: EnvironmentFormMetadata | null,
  variables: EnvironmentVariable[],
  changes: EnvironmentDraft,
): string | null {
  const declared = new Set(
    variables.filter((v) => v.origin !== "custom").map((v) => v.name),
  );
  if (
    Object.entries(changes).some(
      ([name, value]) =>
        !environmentKeyEditable(name, declared) ||
        (value !== null &&
          (/[\r\n\0]/.test(value) ||
            new TextEncoder().encode(value).length > 8192)),
    )
  )
    return "invalidValue";
  const keys = new Set(storedEnvironmentKeys(metadata));
  for (const [key, value] of Object.entries(changes)) {
    if (value === null) keys.delete(key);
    else keys.add(key);
  }
  if (
    keys.size > 64 ||
    Object.keys(changes).length > 64 ||
    new TextEncoder().encode(JSON.stringify(changes)).length > 65536
  )
    return "limit";
  return null;
}
