// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from "vitest";
import { claimNotificationDelivery } from "../notificationDeliveryClaim";
beforeEach(() => {
  localStorage.clear();
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    value: "visible",
  });
  Object.defineProperty(navigator, "locks", {
    configurable: true,
    value: undefined,
  });
});
it("keeps one transient delivery per account and revision without persisting message content", async () => {
  expect(await claimNotificationDelivery("7:1", 10, 1)).toBe(true);
  expect(await claimNotificationDelivery("7:1", 10, 1)).toBe(false);
  expect(await claimNotificationDelivery("7:1", 10, 2)).toBe(true);
  expect(await claimNotificationDelivery("8:1", 10, 1)).toBe(true);
  expect(
    JSON.parse(localStorage.getItem("tyravex:notification-delivery:7:1")!),
  ).toHaveLength(2);
});
it("does not consume another tab's visible delivery while hidden", async () => {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    value: "hidden",
  });
  expect(await claimNotificationDelivery("7:1", 10, 1)).toBe(false);
  expect(localStorage.length).toBe(0);
});
it("uses the browser lock when available", async () => {
  const request = vi.fn(async (_key, claim) => claim());
  Object.defineProperty(navigator, "locks", {
    configurable: true,
    value: { request },
  });
  expect(await claimNotificationDelivery("7:1", 10, 1)).toBe(true);
  expect(request).toHaveBeenCalledOnce();
});
