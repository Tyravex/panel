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
    prerelease?: boolean;
  } | null;
  updateAvailable: boolean;
  checkedAt: string | null;
  checking: boolean;
  error: "RELEASE_UNAVAILABLE" | "RATE_LIMITED" | null;
  installation: "development" | "release";
  policy?: import("./settings").PanelUpdateSettings;
  eligibility?: "AVAILABLE" | "CURRENT" | "IGNORED" | "PINNED" | "DEVELOPMENT";
  executor?: import("./installation").PanelUpdateExecutorStatus;
}
export * from "./settings";
export * from "./installation";
export * from "./progress";
export * from "./plugin-compatibility";

export interface PanelUpdateCheckHistory {
  id: string;
  createdAt: string;
  result: "SUCCESS" | "FAILED";
  channel: "stable" | "testing";
  version: string | null;
  error: string | null;
}
