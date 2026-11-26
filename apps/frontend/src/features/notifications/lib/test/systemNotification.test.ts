import { expect, it } from "vitest";
import { notificationPresentation } from "../notificationPresentation";
it.each([
  ["nodeOffline", "/admin/nodes/node-1"],
  ["jobFailed", "/services/node-1"],
  ["backupFailed", "/admin/settings/system/backups"],
  ["diskLow", "/admin/settings/system/diagnostics"],
  ["certificateExpiring", "/admin/settings/system/diagnostics"],
  ["backupStorageLow", "/admin/settings/system/backups"],
  ["smtpFailed", "/admin/settings/system/mail"],
])(
  "presents %s as an error with resource identity and a bounded local route",
  (event, href) => {
    const notification = {
      id: 1,
      read: false,
      createdAt: "2026-11-26T12:00:00Z",
      content:
        "tyravex:system:v1:" +
        JSON.stringify({
          event,
          resourceId: "node-1",
          resourceName: "Test node",
          severity: "error",
        }),
    };
    expect(notificationPresentation(notification)).toMatchObject({
      href,
      severity: "error",
      serviceId: "node-1",
      serviceName: "Test node",
      descriptionKey: `system_${event}`,
    });
    expect(
      notificationPresentation({
        ...notification,
        content:
          "tyravex:system:v1:" +
          JSON.stringify({
            event,
            resourceId: "javascript:alert(1)",
            resourceName: "fake",
          }),
      }).href,
    ).toBeNull();
  },
);
