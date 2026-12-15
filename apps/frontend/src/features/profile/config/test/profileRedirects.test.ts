import { expect, it } from "vitest";
import { profileSettingsRedirect } from "../profileRedirects";

it.each([
  ["", "", null],
  ["?tab=avatar", "", "/profile#avatar"],
  ["?tab=security", "", "/profile#password"],
  ["?tab=security", "#service-appearance", "/profile#password"],
  ["?tab=appearance", "", "/settings/appearance"],
  ["", "#service-appearance", "/settings/appearance"],
  ["?tab=unknown", "", null],
])("preserves profile bookmark %s %s", (search, hash, target) => {
  expect(profileSettingsRedirect(search ?? "", hash ?? "")).toBe(target);
});
