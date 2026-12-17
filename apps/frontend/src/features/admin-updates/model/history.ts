import type { PanelUpdateInstallation } from "@shared/types";
import { elapsedSeconds } from "./presentation";
export function filterOperations(
  rows: PanelUpdateInstallation[],
  search: string,
  status: string,
  days: number,
  now = Date.now(),
) {
  const term = search.trim().toLocaleLowerCase();
  return rows.filter(
    (row) =>
      (!term ||
        [row.id, row.version, row.previousVersion, row.operation].some(
          (value) => value?.toLocaleLowerCase().includes(term),
        )) &&
      (status === "all" || row.status === status) &&
      (!days || Date.parse(row.createdAt) >= now - days * 86_400_000),
  );
}
export function installationStatistics(rows: PanelUpdateInstallation[]) {
  const installations = rows.filter((row) => row.operation === "INSTALL");
  const verified = installations.filter(
    (row) =>
      row.status === "SUCCEEDED" &&
      row.healthVerified &&
      !["ROLLING_BACK", "ROLLED_BACK", "RECOVERY_REQUIRED"].includes(row.phase),
  );
  const durations = verified
    .map(elapsedSeconds)
    .filter((value): value is number => value !== null);
  return {
    total: installations.length,
    verified: verified.length,
    failed: installations.filter((row) => row.status === "FAILED").length,
    average: durations.length
      ? Math.round(
          durations.reduce((sum, value) => sum + value, 0) / durations.length,
        )
      : null,
  };
}
