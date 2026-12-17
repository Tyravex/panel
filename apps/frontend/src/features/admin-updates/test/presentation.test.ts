import { expect, it } from "vitest";
import type {
  PanelReleaseStatus,
  PanelUpdateInstallation,
} from "@shared/types";
import {
  releasePresentation,
  operationStatusKey,
  operationTone,
} from "../model/presentation";
import { filterOperations, installationStatistics } from "../model/history";
const release: PanelReleaseStatus = {
  current: { version: "1.0.0", commit: null, builtAt: null, channel: "stable" },
  latest: {
    version: "1.0.0",
    tag: "v1.0.0",
    url: "https://github.com/Tyravex/panel/releases/tag/v1.0.0",
    publishedAt: "2026-12-15T10:00:00Z",
    notes: "",
  },
  checkedAt: "2026-12-15T10:00:00Z",
  updateAvailable: false,
  checking: false,
  error: null,
  installation: "release",
};
const row: PanelUpdateInstallation = {
  id: "one",
  operation: "INSTALL",
  version: "1.0.0",
  status: "SUCCEEDED",
  phase: "SUCCEEDED",
  healthVerified: true,
  progress: 100,
  error: null,
  plan: null,
  createdAt: "2026-12-15T10:00:00Z",
  finishedAt: "2026-12-15T10:01:00Z",
};
it("confirms an up-to-date panel only after a successful matching check", () => {
  expect(releasePresentation(release)).toBe("current");
  expect(releasePresentation(release, true)).toBe("unavailable");
  expect(releasePresentation({ ...release, error: "RATE_LIMITED" })).toBe(
    "unavailable",
  );
  expect(releasePresentation({ ...release, checkedAt: null })).toBe(
    "unchecked",
  );
  expect(releasePresentation({ ...release, latest: null })).toBe("unchecked");
  expect(
    releasePresentation({
      ...release,
      latest: { ...release.latest!, version: "1.0.1" },
    }),
  ).toBe("restricted");
  expect(releasePresentation({ ...release, eligibility: "IGNORED" })).toBe(
    "restricted",
  );
  expect(releasePresentation({ ...release, updateAvailable: true })).toBe(
    "available",
  );
  expect(releasePresentation({ ...release, installation: "development" })).toBe(
    "development",
  );
});
it("keeps an unverified installation out of success labels and average duration", () => {
  const pending = { ...row, id: "two", healthVerified: false };
  expect(operationStatusKey(pending)).toContain("HEALTH_CHECK");
  expect(operationTone(pending)).not.toContain("emerald");
  expect(
    installationStatistics([
      row,
      pending,
      { ...row, operation: "PLAN" },
      { ...row, status: "FAILED" },
    ]),
  ).toEqual({ total: 3, verified: 1, failed: 1, average: 60 });
});
it("combines history search, status and date filters without changing the source", () => {
  const rows = [
    row,
    {
      ...row,
      id: "old",
      version: "0.9.0",
      status: "FAILED" as const,
      createdAt: "2026-11-01T10:00:00Z",
    },
  ];
  const now = Date.parse("2026-12-15T12:00:00Z");
  expect(filterOperations(rows, "ONE", "SUCCEEDED", 7, now)).toEqual([row]);
  expect(filterOperations(rows, "", "FAILED", 7, now)).toEqual([]);
  expect(filterOperations(rows, "0.9", "all", 0, now)).toEqual([rows[1]]);
  expect(rows).toHaveLength(2);
});

it.each(["ROLLING_BACK", "ROLLED_BACK", "RECOVERY_REQUIRED"])(
  "distinguishes %s from a generic failure or successful command receipt",
  (phase) => {
    for (const status of ["FAILED", "SUCCEEDED"] as const) {
      const recovery = { ...row, phase, status };
      expect(operationStatusKey(recovery)).toBe(
        `panelUpdates.deployment.phases.${phase}`,
      );
      expect(operationTone(recovery)).toContain("amber");
      expect(operationTone(recovery)).not.toContain("emerald");
      expect(installationStatistics([recovery]).verified).toBe(0);
    }
  },
);

it("labels a failed plan or download without claiming that rollback occurred", () => {
  for (const operation of ["PLAN", "DOWNLOAD"] as const) {
    const failed = {
      ...row,
      operation,
      status: "FAILED" as const,
      phase: "FAILED",
    };
    expect(operationStatusKey(failed)).toBe(
      "panelUpdates.installer.phases.FAILED",
    );
    expect(operationTone(failed)).toContain("rose");
  }
});
