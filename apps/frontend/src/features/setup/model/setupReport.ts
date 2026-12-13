import type { SetupChecks, SetupInput } from "@shared/types";
/** Build a fixed public projection; setup codes, credentials and account details never enter reports. */
export function createSetupReport(checks: SetupChecks, input: SetupInput) {
    return {
        schemaVersion: 1, generatedAt: new Date().toISOString(), ready: checks.ready,
        checks: checks.checks.map(({ key, status }) => ({ key, status })),
        ...(checks.report ? { readiness: {
                format: checks.report.format, generatedAt: checks.report.generatedAt,
                deployment: { installationMode: checks.report.deployment.installationMode, proxyMode: checks.report.deployment.proxyMode, proxyHttpPort: checks.report.deployment.proxyHttpPort },
                runtime: { nodeMajor: checks.report.runtime.nodeMajor, platform: checks.report.runtime.platform, architecture: checks.report.runtime.architecture },
                storage: { freeBytes: checks.report.storage.freeBytes },
            } } : {}),
        panel: { name: input.panelName, language: input.language, timeZone: input.timeZone, registrationEnabled: input.registrationEnabled },
    };
}
export function downloadSetupReport(checks: SetupChecks, input: SetupInput) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(createSetupReport(checks, input), null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "tyravex-readiness.json";
    link.click();
    URL.revokeObjectURL(url);
}
