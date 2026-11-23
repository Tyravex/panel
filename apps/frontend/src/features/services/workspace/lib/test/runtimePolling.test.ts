import { AxiosError } from "axios";
import { describe, expect, it } from "vitest";
import { runtimePollInterval } from "../runtimePolling";

describe("Runtime polling budget", () => {
  it("uses a slower interval when a service is stopped", () => {
    const running = runtimePollInterval("1:service", true, 0, null) as number;
    expect(running).toBeGreaterThanOrEqual(9000);
    expect(running).toBeLessThanOrEqual(11000);
    expect(runtimePollInterval("1:service", false, 0, null)).toBe(running * 2);
  });
  it("backs off failures and resumes normal polling after success", () => {
    const interval = (failures: number) =>
      runtimePollInterval(
        "key",
        true,
        failures,
        new Error("offline"),
      ) as number;
    expect(interval(2)).toBe(interval(1) * 2);
    expect(interval(3)).toBe(interval(2) * 2);
    expect(interval(10)).toBe(interval(3));
    expect(interval(0)).toBeLessThan(interval(1));
  });
  it.each([401, 403, 404])(
    "stops periodic requests after HTTP %s",
    (status) => {
      const error = new AxiosError();
      error.response = { status } as AxiosError["response"];
      expect(runtimePollInterval("key", true, 1, error)).toBe(false);
    },
  );
  it("continues checking an unavailable agent and spreads intervals across services", () => {
    const error = new AxiosError();
    error.response = { status: 409 } as AxiosError["response"];
    expect(runtimePollInterval("key", true, 1, error)).toBeGreaterThan(10000);
    expect(runtimePollInterval("a", true, 0, null)).not.toBe(
      runtimePollInterval("b", true, 0, null),
    );
  });
});
