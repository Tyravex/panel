import { describe, expect, it } from "vitest";
import { hasNpmTermination, runtimeLogLines } from "../runtimeLogLines";

describe("Runtime log tail", () => {
  it("detects npm termination without dropping or reclassifying other errors", () => {
    const lines = runtimeLogLines(
      "2026-11-19T09:20:14Z npm error signal SIGTERM\n2026-11-19T09:20:14Z npm error command failed",
    );
    expect(hasNpmTermination(lines)).toBe(true);
    expect(lines).toHaveLength(2);
    expect(
      hasNpmTermination(
        runtimeLogLines("npm error signal SIGKILL\nError: invalid token"),
      ),
    ).toBe(false);
  });
  it("preserves IDs across tail changes and keeps timestamps separate from the message", () => {
    const first = "2026-11-18T00:00:00.123456789Z first";
    const second = "2026-11-18T00:00:01Z second";
    const previous = runtimeLogLines(`${first}\n${second}\n`);
    const current = runtimeLogLines(`${second}\n2026-11-18T00:00:02Z third\n`);
    expect(current[0].id).toBe(previous[1].id);
    expect(current[0].text).toBe("second");
    expect(current[0].timestamp).toBe("2026-11-18T00:00:01Z");
  });
});
