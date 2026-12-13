export interface PanelUpdateSettings {
  automaticChecks: boolean;
  channel: "stable" | "testing";
  checkIntervalHours: number;
  automaticDownload: boolean;
  automaticInstall: boolean;
  automaticScope: "patch" | "minor";
  windowStart: string;
  windowEnd: string;
  timeZone: string;
  updateDays: number[];
  pinnedVersion: string | null;
  ignoredVersions: string[];
}

export const DEFAULT_PANEL_UPDATE_SETTINGS: PanelUpdateSettings = {
  automaticChecks: true,
  channel: "stable",
  checkIntervalHours: 6,
  automaticDownload: false,
  automaticInstall: false,
  automaticScope: "patch",
  windowStart: "02:00",
  windowEnd: "04:00",
  timeZone: "UTC",
  updateDays: [0, 1, 2, 3, 4, 5, 6],
  pinnedVersion: null,
  ignoredVersions: [],
};

export function panelUpdateVersion(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 80) return null;
  const core = "(?:0|[1-9]\\d{0,8})";
  return (
    new RegExp(
      `^v?(${core}\\.${core}\\.${core}(?:-(?:beta|rc)\\.${core})?)$`,
    ).exec(value)?.[1] ?? null
  );
}

export function validatePanelUpdateSettings(value: Record<string, unknown>) {
  const fail = (): never => {
    throw new Error("INVALID_CONFIGURATION");
  };
  if (!["stable", "testing"].includes(String(value.channel))) fail();
  if (!["patch", "minor"].includes(String(value.automaticScope))) fail();
  if (
    !Number.isSafeInteger(value.checkIntervalHours) ||
    Number(value.checkIntervalHours) < 1 ||
    Number(value.checkIntervalHours) > 168
  )
    fail();
  for (const key of ["windowStart", "windowEnd"])
    if (
      typeof value[key] !== "string" ||
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(value[key] as string)
    )
      fail();
  if (value.windowStart === value.windowEnd) fail();
  if (
    typeof value.timeZone !== "string" ||
    !value.timeZone ||
    value.timeZone.length > 100
  )
    fail();
  try {
    new Intl.DateTimeFormat("en", { timeZone: value.timeZone as string });
  } catch {
    fail();
  }
  if (
    !Array.isArray(value.updateDays) ||
    !value.updateDays.length ||
    value.updateDays.length > 7 ||
    new Set(value.updateDays).size !== value.updateDays.length ||
    value.updateDays.some(
      (day: unknown) =>
        !Number.isInteger(day) || Number(day) < 0 || Number(day) > 6,
    )
  )
    fail();
  const validVersion = (version: unknown) =>
    typeof version === "string" &&
    panelUpdateVersion(version) === version &&
    (value.channel === "testing" || !version.includes("-"));
  if (value.pinnedVersion !== null && !validVersion(value.pinnedVersion))
    fail();
  if (
    !Array.isArray(value.ignoredVersions) ||
    value.ignoredVersions.length > 50 ||
    new Set(value.ignoredVersions).size !== value.ignoredVersions.length ||
    !value.ignoredVersions.every(validVersion)
  )
    fail();
  if (
    value.pinnedVersion &&
    (value.ignoredVersions as string[]).includes(value.pinnedVersion as string)
  )
    fail();
  if (value.automaticInstall && !value.automaticDownload)
    throw new Error('PANEL_UPDATE_DOWNLOAD_REQUIRED');
}
