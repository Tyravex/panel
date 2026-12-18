import { expect, it } from "vitest";
import { createInstance } from "i18next";
import {
  DEFAULT_CONFIGURATION,
  defaultAlertManagement,
  emptyAlertRecipients,
} from "@shared/types";
import {
  configurationDisplayChanges,
  configurationTechnicalChanges,
} from "../lib/configurationPresentation";
import { configurationValueLabel } from "../lib/configurationLabels";
import { alertRuleDefaults } from "../../notifications/management/lib/alertRuleDefaults";
import en from "@/shared/i18n/locales/en/adminSettings.json";

it("shows only the changed nested recipient selection when an inherited rule is first materialized", () => {
  const before = { ...DEFAULT_CONFIGURATION.alerts, management: null };
  const rule = {
    ...alertRuleDefaults("nodeOffline", before),
    recipientMode: "extend" as const,
    recipients: { ...emptyAlertRecipients(), roleIds: ["owner", "admin"] },
  };
  const after = {
    ...before,
    management: { ...defaultAlertManagement(), rules: [rule] },
  };
  const rows = configurationDisplayChanges(
    [{ field: "management", before: null, after: after.management }],
    before,
    after,
  );
  expect(rows.map((row) => row.field)).toEqual([
    "management.rules.nodeOffline.recipientMode",
    "management.rules.nodeOffline.recipients.roleIds",
  ]);
  expect(rows[1].after).toEqual(["owner", "admin"]);
});

it("compares policies by event rather than array order and retains unknown future fields", () => {
  const settings = DEFAULT_CONFIGURATION.alerts;
  const node = alertRuleDefaults("nodeOffline", settings),
    disk = alertRuleDefaults("diskLow", settings);
  const before = { ...defaultAlertManagement(), rules: [node, disk] };
  const after = {
    ...before,
    rules: [{ ...disk, repeatMinutes: 30 }, node],
    futurePolicy: { enabled: true },
  };
  const rows = configurationDisplayChanges(
    [{ field: "management", before, after }],
    settings,
    settings,
  );
  expect(rows.map((row) => row.field)).toContain(
    "management.rules.diskLow.repeatMinutes",
  );
  expect(rows.map((row) => row.field)).toContain(
    "management.futurePolicy.enabled",
  );
  expect(rows.some((row) => row.field.includes("nodeOffline"))).toBe(false);
});

it("discloses explicit storage changes even when they match today's defaults", () => {
  const rows = configurationDisplayChanges(
    [{ field: "management", before: null, after: defaultAlertManagement() }],
    DEFAULT_CONFIGURATION.alerts,
    DEFAULT_CONFIGURATION.alerts,
  );
  expect(rows).toHaveLength(1);
  expect(rows[0].field).toBe("management");
});

it("resolves accessible names, retains unknown selections and never mutates the source", async () => {
  const i18n = createInstance();
  await i18n.init({ lng: "en", resources: { en: { translation: en } } });
  const context = {
    t: i18n.t,
    directory: {
      roles: [
        { id: "owner", name: "Owner", permissions: [], _count: { users: 1 } },
      ],
      users: [],
      permissions: [],
      canReadUsers: false,
      canReadRoles: true,
      userLimit: 200,
      roleLimit: 100,
    },
  };
  const roles = ["owner", "outside-page"];
  expect(configurationValueLabel(roles, ["roleIds"], context)).toBe(
    "Owner, Role (outside-page)",
  );
  expect(roles).toEqual(["owner", "outside-page"]);
  expect(configurationValueLabel(null, ["management"], context)).toBe(
    "Default / inherited settings",
  );
  expect(configurationValueLabel(30, ["repeatMinutes"], context)).toContain(
    "30",
  );
});

it("redacts sensitive values from technical details as well as the human summary", () => {
  const source = [
    {
      field: "settings",
      before: { password: "old-secret" },
      after: { nested: { apiToken: "new-secret" }, enabled: true },
    },
    { field: "smtpPassword", before: "one", after: "two" },
  ];
  const details = JSON.stringify(configurationTechnicalChanges(source));
  expect(details).not.toContain("old-secret");
  expect(details).not.toContain("new-secret");
  expect(details).not.toContain('"one"');
  expect(source[0].before).toEqual({ password: "old-secret" });
});
