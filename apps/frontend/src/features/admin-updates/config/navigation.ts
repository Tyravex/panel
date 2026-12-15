export const panelUpdatesPath = "/admin/updates";
export const updateViews = [
  "overview",
  "history",
  "settings",
  "advanced",
] as const;
export type UpdateView = (typeof updateViews)[number];
export const updateViewPath = (view: UpdateView) =>
  view === "overview" ? panelUpdatesPath : `${panelUpdatesPath}/${view}`;
export const generalUpdateFields = [
  "channel",
  "automaticChecks",
  "checkIntervalHours",
  "automaticDownload",
  "automaticInstall",
] as const;
export const advancedUpdateFields = [
  "automaticScope",
  "windowStart",
  "windowEnd",
  "timeZone",
  "updateDays",
  "pinnedVersion",
  "ignoredVersions",
] as const;
