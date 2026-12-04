import type { ServiceWebLink } from "./service-presentation.types";

/** Explicit navigation URLs only. No fetching, credentials or token query strings. */
export function serviceWebLinks(input: unknown): ServiceWebLink[] | null {
  if (!Array.isArray(input) || input.length > 3) return null;
  const result: ServiceWebLink[] = [];
  const kinds = new Set<string>();
  for (const entry of input) {
    if (
      !entry ||
      typeof entry !== "object" ||
      Array.isArray(entry) ||
      Object.keys(entry).sort().join(",") !== "kind,url" ||
      !["panel", "website", "map"].includes(entry.kind) ||
      typeof entry.url !== "string" ||
      entry.url.length > 2048 ||
      /[\u0000-\u0020\u007f]/.test(entry.url) ||
      kinds.has(entry.kind)
    )
      return null;
    try {
      const url = new URL(entry.url);
      if (
        !["http:", "https:"].includes(url.protocol) ||
        !url.hostname ||
        url.username ||
        url.password ||
        url.search
      )
        return null;
      result.push({ kind: entry.kind, url: url.href });
      kinds.add(entry.kind);
    } catch {
      return null;
    }
  }
  return result;
}
