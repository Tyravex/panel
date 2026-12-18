import { expect, it } from "vitest";
import {
  notificationPanelContext,
  notificationHistoryPath,
  notificationSettingsPath,
} from "../notificationPanelContext";
it.each(["/admin", "/admin/notifications", "/admin/nodes/node-1"])(
  "recognizes administrative context: %s",
  (path) => expect(notificationPanelContext(path)).toBe("ADMIN"),
);
it.each(["/dashboard", "/notifications", "/administrator", "/services/admin"])(
  "keeps personal context at route boundaries: %s",
  (path) => expect(notificationPanelContext(path)).toBe("PERSONAL"),
);
it("reuses existing personal settings and administrative alert policy pages", () => {
  expect(notificationHistoryPath("ADMIN")).toBe("/admin/notifications");
  expect(notificationHistoryPath("PERSONAL")).toBe("/notifications");
  expect(notificationSettingsPath("ADMIN")).toBe(
    "/admin/account/notifications",
  );
  expect(notificationSettingsPath("PERSONAL")).toBe("/settings/notifications");
});
