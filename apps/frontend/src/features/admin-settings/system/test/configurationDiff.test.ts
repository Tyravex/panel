import { expect, it } from "vitest";
import { configurationChanges } from "../lib/configurationDiff";

it("compares nested configuration values without depending on JSON object key order", () => {
  expect(
    configurationChanges(
      { presets: [{ id: "small", name: "Small" }] },
      { presets: [{ name: "Small", id: "small" }] },
    ),
  ).toEqual([]);
  expect(
    configurationChanges(
      { presets: [{ id: "small", memoryMb: 512 }] },
      { presets: [{ id: "small", memoryMb: 1024 }] },
    ),
  ).toEqual([
    {
      field: "presets",
      before: [{ id: "small", memoryMb: 512 }],
      after: [{ id: "small", memoryMb: 1024 }],
    },
  ]);
});
it("limits comparisons to the edited section and ignores server-managed MFA metadata", () => {
  const before = {
    loginIpLimit: 30,
    requireAdminMfa: false,
    mfaRequiredSince: null,
  };
  const after = {
    loginIpLimit: 40,
    requireAdminMfa: true,
    mfaRequiredSince: "2026-01-01",
  };
  expect(configurationChanges(before, after, ["loginIpLimit"])).toEqual([
    { field: "loginIpLimit", before: 30, after: 40 },
  ]);
  expect(
    configurationChanges(before, { ...before, mfaRequiredSince: "2026-01-01" }),
  ).toEqual([]);
  expect(before.requireAdminMfa).toBe(false);
});
