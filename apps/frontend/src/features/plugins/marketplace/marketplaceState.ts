import type { PluginStatus } from "@shared/types";
import { newerNativeVersion } from "../native/nativePluginVersions";

export type MarketplaceState =
  | "available"
  | "installed"
  | "disabled"
  | "update"
  | "busy"
  | "failed"
  | "unavailable"
  | "unknown"
  | "verification_failed"
  | "incompatible";
export type PublicationState = "published" | "unpublished" | "unverified";

export function publicationState(
  version: string | null,
  verified: boolean,
): PublicationState {
  return verified ? (version ? "published" : "unpublished") : "unverified";
}

/** An optional plugin-owned card is not evidence that native code is available in both applications. */
export function marketplaceState(input: {
  known: boolean;
  verificationFailed?: boolean;
  available: boolean;
  compatible: boolean;
  version?: string | null;
  installed?: { status: PluginStatus; version: string } | null;
}): MarketplaceState {
  if (input.verificationFailed) return "verification_failed";
  if (!input.known) return "unknown";
  const installed = input.installed;
  if (
    installed &&
    !["INSTALLED", "DISABLED", "FAILED"].includes(installed.status)
  )
    return "busy";
  if (installed?.status === "FAILED") return "failed";
  if (!input.available) return "unavailable";
  if (!input.compatible) return "incompatible";
  if (installed && newerNativeVersion(input.version, installed.version))
    return "update";
  if (installed)
    return installed.status === "DISABLED" ? "disabled" : "installed";
  return "available";
}

export const marketplaceTones: Record<
  MarketplaceState,
  "success" | "warning" | "danger" | "neutral"
> = {
  available: "neutral",
  installed: "success",
  disabled: "danger",
  update: "warning",
  busy: "warning",
  failed: "danger",
  unavailable: "warning",
  unknown: "neutral",
  verification_failed: "warning",
  incompatible: "danger",
};
