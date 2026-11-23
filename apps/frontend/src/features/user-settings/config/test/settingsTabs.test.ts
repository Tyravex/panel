import { expect, it } from "vitest";
import { getSettingsTab } from "../settingsTabs";
it("keeps user preferences separate from account security and defaults safely", () => {
  expect(getSettingsTab("")).toBe("notifications");
  expect(getSettingsTab("?tab=appearance")).toBe("appearance");
  expect(getSettingsTab("?tab=session")).toBe("session");
  expect(getSettingsTab("?tab=security")).toBe("notifications");
});
