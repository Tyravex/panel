import { describe, expect, it } from "vitest";
import {
  environmentDraftError,
  environmentVariables,
} from "../lib/environmentDraft";
const metadata = {
  configured: ["TOKEN"],
  required: ["TOKEN"],
  missing: [],
  stored: ["TOKEN", "EMPTY"],
  variables: [
    { name: "TOKEN", required: true, secret: true, origin: "egg" as const },
  ],
};
describe("Environment change validation", () => {
  it("retains empty stored names and file-only rows while classifying custom variables", () => {
    expect(
      environmentVariables(
        { ...metadata, fileValues: { FILE_KEY: "private" } },
        [],
        ["NEW_KEY"],
      ).map((v) => [v.name, v.origin]),
    ).toEqual([
      ["TOKEN", "egg"],
      ["NEW_KEY", "custom"],
      ["EMPTY", "custom"],
      ["FILE_KEY", "custom"],
    ]);
  });
  it("blocks reserved custom names, multiline values and byte-size overflow", () => {
    const invalid: Record<string, string>[] = [
      { PATH: "override" },
      { TOKEN: "line\nline" },
      { TOKEN: "ą".repeat(4097) },
    ];
    for (const changes of invalid)
      expect(environmentDraftError(metadata, metadata.variables, changes)).toBe(
        "invalidValue",
      );
  });
  it("enforces the total variable limit while allowing an explicit removal and replacement", () => {
    const full = {
      ...metadata,
      stored: Array.from({ length: 64 }, (_, i) => `KEY_${i}`),
    };
    expect(environmentDraftError(full, [], { ANOTHER: "value" })).toBe("limit");
    expect(
      environmentDraftError(full, [], { KEY_0: null, ANOTHER: "value" }),
    ).toBe(null);
  });
});
