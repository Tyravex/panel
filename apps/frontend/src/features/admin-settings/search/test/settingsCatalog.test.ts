import { expect, it } from "vitest";
import { searchSettings, settingsCatalog } from "../model/settingsCatalog";
const translate = (key: string) =>
  ({
    "adminSettings.configuration.fields.port": "Port SMTP",
    "adminSettings.configuration.sections.mail": "Poczta",
    "adminSettings.configuration.fields.requireAdminMfa":
      "Wymagaj 2FA administratorów",
  })[key] ?? key;
it("searches translated field/section metadata and preserves the exact field link", () => {
  expect(
    searchSettings("poczta smtp port", ["mail:read"], translate).map(
      (entry) => entry.path,
    ),
  ).toEqual(["/admin/settings/system/mail/edit?field=port"]);
  expect(
    searchSettings("2fa administratorow", ["security:read"], translate).map(
      (entry) => entry.id,
    ),
  ).toEqual(["security.requireAdminMfa"]);
});
it("filters unreadable sections before exposing search metadata or action paths", () => {
  expect(searchSettings("port", ["settings:read"], translate)).toEqual([]);
  expect(searchSettings("2fa", ["mail:read"], translate)).toEqual([]);
  expect(searchSettings("smtp", [], translate)).toEqual([]);
});
it("excludes server-managed fields and never indexes live values or credentials", () => {
  expect(
    settingsCatalog.some((entry) => entry.id.endsWith("mfaRequiredSince")),
  ).toBe(false);
  expect(
    searchSettings("mfaRequiredSince", ["security:read"], translate),
  ).toEqual([]);
  expect(
    searchSettings("secret-host.example.invalid", ["mail:read"], translate),
  ).toEqual([]);
  expect(searchSettings("   ", ["mail:read"], translate)).toEqual([]);
});
