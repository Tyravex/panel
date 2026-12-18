import { describe, it, expect } from "vitest";
import { DEFAULT_CONFIGURATION, defaultAlertManagement } from "@shared/types";
import {
  updateAlertRoleTargets,
  inheritedAlertRole,
} from "../lib/alertRoleMatrix";
describe("Alert role matrix draft changes", () => {
  it("bulk assignment deduplicates stable IDs and preserves roles outside the visible directory", () => {
    const initial = defaultAlertManagement(),
      settings = DEFAULT_CONFIGURATION.alerts;
    let value = updateAlertRoleTargets(
      initial,
      settings,
      "nodeOffline",
      ["outside", "ops"],
      true,
    );
    value = updateAlertRoleTargets(
      value,
      settings,
      "nodeOffline",
      ["ops", "team"],
      true,
    );
    expect(value.rules[0].recipients.roleIds).toEqual([
      "outside",
      "ops",
      "team",
    ]);
    value = updateAlertRoleTargets(
      value,
      settings,
      "nodeOffline",
      ["ops", "team"],
      false,
    );
    expect(value.rules[0].recipients.roleIds).toEqual(["outside"]);
    expect(initial.rules).toEqual([]);
    expect(value.rules[0].recipientMode).toBe("extend");
  });
  it("shows inherited criteria without implying that role targeting grants resource permissions", () => {
    const config = defaultAlertManagement();
    const role = {
      id: "ops",
      name: "Operations",
      permissions: [{ name: "node:read" }, { name: "system:read" }],
      _count: { users: 2 },
    };
    expect(
      inheritedAlertRole(
        config,
        DEFAULT_CONFIGURATION.alerts,
        "nodeOffline",
        role,
      ),
    ).toBe(true);
    expect(
      inheritedAlertRole(config, DEFAULT_CONFIGURATION.alerts, "nodeOffline", {
        ...role,
        permissions: [{ name: "system:read" }],
      }),
    ).toBe(false);
  });
});
