/** The initial Steam recipe deliberately supports only anonymous Valheim on Linux amd64. */
export const VALHEIM_RUNTIME_IMAGE =
  "docker.io/steamcmd/steamcmd@sha256:a42d62fd3bf4f0a70d4d83c16dfd03a080a50ab02dab91cf2e32e6084e14a509";
export interface ServiceSteamProject {
  hostIp?: string;
  kind: "steam";
  appId: 896660;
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
