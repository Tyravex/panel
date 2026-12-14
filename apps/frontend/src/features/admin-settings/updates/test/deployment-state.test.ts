// @vitest-environment jsdom
import { beforeEach, expect, it } from "vitest";
import { AxiosError } from "axios";
import type { PanelUpdateInstallation } from "@shared/types";
import {
  deploymentPhase,
  stageProgress,
  temporaryDisconnect,
} from "../model/deployment-state";
import {
  publicDeploymentKey,
  recalledDeployment,
  rememberDeployment,
} from "../model/deployment-storage";
const row: PanelUpdateInstallation = {
  id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
  operation: "INSTALL",
  version: "1.0.1",
  status: "RUNNING",
  phase: "STARTING",
  progress: 85,
  completedStages: ["download", "verify", "backup", "install", "migrate"],
  error: null,
  plan: null,
  createdAt: new Date().toISOString(),
  finishedAt: null,
};
beforeEach(() => localStorage.clear());
it("retains the active operation across reload without secrets or a replayable plan", () => {
  rememberDeployment(1, {
    ...row,
    events: [{ phase: "STARTING", at: Date.now(), level: "info" }],
    backupId: "private-backup",
    plan: { planHash: "SECRET" } as never,
  });
  expect(recalledDeployment(1)?.id).toBe(row.id);
  expect(recalledDeployment(2)).toBeUndefined();
  const saved = localStorage.getItem(publicDeploymentKey)!;
  expect(saved).not.toContain("SECRET");
  expect(saved).not.toContain("private-backup");
  expect(saved).not.toContain("events");
});
it("distinguishes restart outages from real authentication errors", () => {
  const network = new AxiosError("Network Error");
  expect(temporaryDisconnect(network)).toBe(true);
  const unauthorized = new AxiosError(
    "Unauthorized",
    "",
    undefined,
    undefined,
    { status: 401 } as never,
  );
  expect(temporaryDisconnect(unauthorized)).toBe(false);
  expect(deploymentPhase(row, true)).toBe("RECONNECTING");
  expect(
    deploymentPhase({ ...row, status: "FAILED", phase: "FAILED" }, true),
  ).toBe("FAILED");
});
it("never counts an unverified success or an arbitrary percentage as completed", () => {
  const unverified = {
    ...row,
    status: "SUCCEEDED" as const,
    phase: "SUCCEEDED",
    progress: 100,
  };
  expect(deploymentPhase(unverified)).toBe("HEALTH_CHECK");
  expect(stageProgress(unverified)).toBe(71);
  expect(stageProgress({ ...unverified, healthVerified: true })).toBe(100);
  rememberDeployment(1, { ...unverified, healthVerified: true });
  expect(localStorage.getItem(publicDeploymentKey)).toBeNull();
});
