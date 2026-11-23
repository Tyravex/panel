import { expect, it } from "vitest";
import { getProfileTab, profileSettingsRedirect } from "../profileTabs";
it("opens account details by default and preserves legacy service appearance links", () => {
  expect(getProfileTab("", "")).toBe("account");
  expect(profileSettingsRedirect("", "#service-appearance")).toBe(
    "/settings?tab=appearance",
  );
  expect(getProfileTab("?tab=avatar", "")).toBe("avatar");
  expect(getProfileTab("?tab=security", "#service-appearance")).toBe(
    "security",
  );
  expect(getProfileTab("?tab=unknown", "")).toBe("account");
  expect(profileSettingsRedirect('?tab=security', '#service-appearance')).toBeNull();
});
