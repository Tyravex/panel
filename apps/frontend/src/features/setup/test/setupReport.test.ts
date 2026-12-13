import { expect, it } from "vitest";
import type { SetupChecks, SetupInput } from "@shared/types";
import { createSetupReport } from "../model/setupReport";
it("exports readiness without account data, credentials or arbitrary response fields", () => {
    const input: SetupInput = { owner: { username: "private-owner", email: "private@example.test", password: "private-password" }, panelName: "Panel", language: "en", timeZone: "UTC", registrationEnabled: false, defaultRole: "User" };
    const checks = { ready: true, token: "private-token", checks: [{ key: "database", status: "passed", password: "private-db-password" }], report: { format: "tyravex.setup-readiness.v1", generatedAt: "2026-12-11T00:00:00.000Z", deployment: { installationMode: "advanced", proxyMode: "external", proxyHttpPort: 8080 }, runtime: { nodeMajor: 24, platform: "linux", architecture: "x64" }, storage: { freeBytes: 1234 }, checks: [], notes: ["private-unexpected-secret"], smtpPassword: "private-smtp-password" } } as unknown as SetupChecks;
    const report = createSetupReport(checks, input);
    expect(report.readiness?.runtime.nodeMajor).toBe(24);
    expect(report.readiness?.deployment.proxyHttpPort).toBe(8080);
    expect(report.checks).toEqual([{ key: "database", status: "passed" }]);
    expect(JSON.stringify(report)).not.toContain("private-");
    expect(JSON.stringify(report)).not.toContain("private@example.test");
});
