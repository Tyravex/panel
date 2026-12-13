export interface PanelBuild {
  version: string;
  commit: string | null;
  builtAt: string | null;
  channel: "development" | "prerelease" | "stable";
}
export interface PanelReleaseStatus {
  current: PanelBuild;
  latest: {
    tag: string;
    version: string;
    url: string;
    publishedAt: string;
    notes: string;
  } | null;
  updateAvailable: boolean;
  checkedAt: string | null;
  checking: boolean;
  error: "RELEASE_UNAVAILABLE" | "RATE_LIMITED" | null;
  installation: "development" | "release";
}
