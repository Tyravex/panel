import { expect, it } from "vitest";
import { getSettingsRedirect } from "../settingsRedirects";

it.each([
  ["", "/settings/notifications"],
  ["?tab=appearance", "/settings/appearance"],
  ["?tab=session", "/settings/preferences"],
  ["?tab=egg-tags", "/settings/preferences"],
  ["?tab=security", "/settings/notifications"],
])("preserves settings bookmark %s", (search, target) => {
  expect(getSettingsRedirect(search)).toBe(target);
});
