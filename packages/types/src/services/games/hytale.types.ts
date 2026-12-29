/** Authentication is delivered only through the session-bound encrypted environment channel. */
export interface ServiceHytaleProject {
  kind: "hytale";
  hostIp?: string;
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

export type HytaleAuthorizationPurpose = "download" | "server";
export interface HytaleAuthorizationStatus {
  purpose: HytaleAuthorizationPurpose;
  connected: boolean;
  username?: string;
  profiles?: { uuid: string; username: string }[];
  pending?: {
    userCode: string;
    verificationUri: string;
    expiresAt: string;
    intervalSeconds: number;
  };
}
