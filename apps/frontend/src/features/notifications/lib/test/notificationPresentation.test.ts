import { expect, it } from "vitest";
import {
  notificationDay,
  notificationPresentation,
  notificationTime,
} from "../notificationPresentation";
import { highestNotificationSeverity } from "../notificationStatus";
import { SUPPORT_NOTIFICATION_EVENTS } from "@/plugins/support-center/contracts";
it("shows service crash identity and directs users to diagnostics", () => {
  const result = notificationPresentation({
    id: 1,
    read: false,
    createdAt: "2026-12-01T10:00:00Z",
    content:
      "tyravex:runtime:v1:" +
      JSON.stringify({
        serviceId: "service-1",
        serviceName: "Minecraft Test",
        kind: "OOM_KILLED",
      }),
  });
  expect(result).toMatchObject({
    severity: "error",
    titleKey: "runtimeTitle",
    descriptionKey: "runtime_OOM_KILLED",
    serviceName: "Minecraft Test",
    serviceId: "service-1",
    href: "/services/service-1/operations",
  });
});

it.each(SUPPORT_NOTIFICATION_EVENTS)(
  "identifies the support event %s without exposing message text",
  (event) => {
    const result = notificationPresentation({
      id: 1,
      read: false,
      createdAt: "2026-11-22T12:00:00Z",
      content:
        "tyravex:support:v1:" +
        JSON.stringify({
          ticketId: "11111111-1111-4111-8111-111111111111",
          serviceId: "service-1",
          serviceName: "Bot",
          staff: false,
          event,
        }),
    });
    expect(result).toMatchObject({
      titleKey: `notification_${event}`,
      reference: "#11111111-1111-4111-8111-111111111111",
      href: "/support/tickets/11111111-1111-4111-8111-111111111111",
    });
    expect(result.severity).toBe(
      event === "STATUS_RESOLVED"
        ? "success"
        : ["ACCESS_REQUESTED", "ACCESS_REJECTED"].includes(event)
          ? "warning"
          : "info",
    );
  },
);

it("presents support notifications with service identity and the correct desk link", () => {
  const notification = {
    id: 1,
    read: false,
    createdAt: "2026-11-22T12:00:00Z",
    content:
      "tyravex:support:v1:" +
      JSON.stringify({
        ticketId: "11111111-1111-4111-8111-111111111111",
        serviceId: "service-1",
        serviceName: "Discord Bot",
        staff: true,
      }),
  };
  expect(notificationPresentation(notification)).toMatchObject({
    namespace: "plugin.tyravex.support-center",
    serviceId: "service-1",
    serviceName: "Discord Bot",
    href: "/admin/support/tickets/11111111-1111-4111-8111-111111111111",
  });
  expect(
    notificationPresentation({
      ...notification,
      content:
        "tyravex:support:v1:" +
        JSON.stringify({ ticketId: "javascript:alert(1)" }),
    }).href,
  ).toBeNull();
});

it.each([
  ["COMPLETED", "success"],
  ["FAILED", "error"],
  ["SKIPPED", "warning"],
  ["UNKNOWN", "warning"],
])("shows structured schedule details for %s", (status, severity) => {
  const result = notificationPresentation({
    id: 1,
    read: false,
    createdAt: "2026-11-19T09:00:00Z",
    content:
      "tyravex:schedule:v1:" +
      JSON.stringify({
        serviceId: "service-1",
        serviceName: "Discord Test",
        scheduleId: "schedule-1",
        scheduleName: "Backup #1",
        action: "BACKUP",
        status,
        errorCode: "STOP_SERVICE_FOR_BACKUP",
      }),
  });
  expect(result).toMatchObject({
    serviceName: "Discord Test",
    scheduleName: "Backup #1",
    action: "BACKUP",
    status,
    severity,
    errorCode: "STOP_SERVICE_FOR_BACKUP",
    href: "/services/service-1/schedules/history?scheduleId=schedule-1",
  });
});
it("prioritizes unread errors and does not generate links from malformed structured data", () => {
  expect(highestNotificationSeverity(["success", "warning", "error"])).toBe(
    "error",
  );
  expect(highestNotificationSeverity([])).toBe("info");
  expect(
    notificationPresentation({
      id: 1,
      read: false,
      createdAt: "2026-11-19T09:00:00Z",
      content: 'tyravex:schedule:v1:{"serviceId":"javascript:alert(1)"}',
    }).href,
  ).toBeNull();
});

it("links schedule outcomes to their history and localizes uncertain results", () => {
  const result = notificationPresentation({
    id: 1,
    read: false,
    createdAt: "2026-11-18T09:00:00Z",
    content: "Service schedule BACKUP: UNKNOWN (service-1).",
  });
  expect(result.descriptionKey).toBe("schedule_UNKNOWN");
  expect(result.href).toBe("/services/service-1/schedules/history");
  expect(result.severity).toBe("warning");
});

it("localizes known installation messages without inventing successful installation status", () => {
  const presentation = notificationPresentation({
    id: 1,
    read: false,
    createdAt: "2026-11-17T09:00:00Z",
    content:
      "Installation requested for service service-1. Waiting for execution.",
  });
  expect(presentation).toMatchObject({
    kind: "installation",
    titleKey: "installationTitle",
    descriptionKey: "installationDescription",
    href: "/services/service-1",
    severity: "info",
  });
});
it("does not derive links from arbitrary message content", () => {
  expect(
    notificationPresentation({
      id: 1,
      read: false,
      createdAt: "2026-11-17T09:00:00Z",
      content: "<script>alert(1)</script>",
    }).href,
  ).toBeNull();
});
it("groups calendar days and formats dates in the selected language", () => {
  const now = new Date(2026, 10, 17, 12).getTime();
  expect(notificationDay(new Date(2026, 10, 17, 10).toISOString(), now)).toBe(
    "today",
  );
  expect(notificationDay(new Date(2026, 10, 16, 23).toISOString(), now)).toBe(
    "yesterday",
  );
  expect(
    notificationTime(new Date(now - 120000).toISOString(), "pl", now).text,
  ).toContain("2 minuty");
});
