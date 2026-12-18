import { beforeEach, expect, it, vi } from "vitest";
import { getNotificationHistory } from "../history.api";
const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/shared/api/client", () => ({ api: mocks }));
beforeEach(() => vi.clearAllMocks());

it("sends scope, resource and local day boundaries with a bounded cursor page", async () => {
  mocks.get.mockResolvedValue({ data: { items: [], nextCursor: null } });
  const signal = new AbortController().signal;
  await getNotificationHistory(
    {
      status: "unread",
      serviceId: "",
      q: "node-1",
      audience: "admin",
      category: "INFRASTRUCTURE",
      resourceType: "NODE",
      from: "2026-12-18",
      to: "2026-12-19",
    },
    15,
    signal,
  );
  expect(mocks.get).toHaveBeenCalledWith("/notifications/history", {
    signal,
    params: {
      status: "unread",
      q: "node-1",
      audience: "admin",
      category: "INFRASTRUCTURE",
      resourceType: "NODE",
      from: new Date("2026-12-18T00:00:00").toISOString(),
      to: new Date("2026-12-19T23:59:59.999").toISOString(),
      cursor: 15,
      limit: 25,
    },
  });
});

it("rejects invalid pagination and discards malformed records", async () => {
  mocks.get.mockResolvedValue({ data: { items: [], nextCursor: -1 } });
  const filters = { status: "all" as const, serviceId: "", q: "" };
  await expect(getNotificationHistory(filters, undefined)).rejects.toThrow(
    "Invalid notification history",
  );
  mocks.get.mockResolvedValue({
    data: { items: [{ id: -1 }], nextCursor: null },
  });
  await expect(getNotificationHistory(filters, undefined)).resolves.toEqual({
    items: [],
    nextCursor: null,
  });
});
