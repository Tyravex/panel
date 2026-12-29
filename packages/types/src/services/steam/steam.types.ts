/** Pinned SteamCMD base shared by the explicitly supported Linux amd64 recipes. */
export const VALHEIM_RUNTIME_IMAGE =
  "docker.io/steamcmd/steamcmd@sha256:a42d62fd3bf4f0a70d4d83c16dfd03a080a50ab02dab91cf2e32e6084e14a509";
export interface ServiceSteamProject {
  hostIp?: string;
  kind: "steam";
  /** The panel and agent independently validate the built-in recipe allowlist. */
  appId: number;
  hostPort: number;
  subdirectory: ".";
  repositoryUrl?: never;
  reference?: never;
  commit?: never;
  bundleId?: never;
  sha256?: never;
  fileCount?: never;
  totalBytes?: never;
}
