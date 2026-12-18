import { expect, it, vi } from "vitest";
import {
  getNotificationSummary,
  parseNotificationSummary,
} from "../summary.api";
const get = vi.hoisted(() => vi.fn());
vi.mock("@/shared/api/client", () => ({ api: { get } }));
const summary = {
  personal: { unread: 3 },
  administrative: {
    unread: 210,
    errorUnread: 200,
    criticalUnread: 2,
    importantUnread: 202,
  },
};
it("keeps authoritative counts beyond the inbox page and forwards cancellation", async () => {
  const signal = new AbortController().signal;
  get.mockResolvedValue({ data: summary });
  expect(await getNotificationSummary(signal)).toEqual(summary);
  expect(get).toHaveBeenCalledWith("/notifications/summary", { signal });
});
it.each([
  null,
  {},
  { personal: { unread: -1 }, administrative: null },
  {
    ...summary,
    administrative: { ...summary.administrative, importantUnread: 1 },
  },
  { ...summary, administrative: { ...summary.administrative, unread: 5 } },
  { ...summary, personal: { unread: NaN } },
])("rejects malformed, negative or inconsistent summaries: %j", (value) => {
  expect(() => parseNotificationSummary(value)).toThrow();
});
it("accepts a personal-only response without fabricating administrative access", () => {
  expect(
    parseNotificationSummary({ personal: { unread: 0 }, administrative: null }),
  ).toEqual({ personal: { unread: 0 }, administrative: null });
});
