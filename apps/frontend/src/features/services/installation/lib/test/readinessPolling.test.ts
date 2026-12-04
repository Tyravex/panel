import { expect, it } from "vitest";
import { AxiosError } from "axios";
import { readinessPollInterval } from "../readinessPolling";

it("quickly rechecks temporary agent contention without making an unsafe start available", () => {
  expect(
    readinessPollInterval(
      { startBlockers: ["AGENT_WORKSPACE_UNAVAILABLE"] },
      null,
    ),
  ).toBe(5000);
  expect(readinessPollInterval({ startBlockers: [] }, null)).toBe(30000);
  expect(
    readinessPollInterval({ startBlockers: ["PROJECT_FILES_REQUIRED"] }, null),
  ).toBe(30000);
});
it("does not repeatedly request inaccessible services", () => {
  for (const status of [401, 403, 404]) {
    const error = new AxiosError("blocked", undefined, undefined, undefined, {
      status,
      data: { message: "WORKSPACE_BUSY" },
    } as never);
    expect(readinessPollInterval(undefined, error)).toBe(false);
  }
});
it("recognizes temporary busy replies while keeping persistent failures slower", () => {
  const error = new AxiosError("busy", undefined, undefined, undefined, {
    status: 409,
    data: { message: "WORKSPACE_BUSY" },
  } as never);
  expect(readinessPollInterval(undefined, error)).toBe(5000);
  expect(
    readinessPollInterval(
      { startBlockers: ["NODE_OFFLINE", "AGENT_WORKSPACE_UNAVAILABLE"] },
      null,
    ),
  ).toBe(30000);
  expect(readinessPollInterval(undefined, new Error("unavailable"))).toBe(
    60000,
  );
});
