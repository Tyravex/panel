import { beforeEach, expect, it } from "vitest";
import {
  parseNotification,
  useNotificationStore,
} from "../notifications.store";

const notification = {
  id: 1,
  content: "Message",
  read: false,
  createdAt: "2026-11-17T09:00:00Z",
};
beforeEach(() => useNotificationStore.getState().reset("7:0"));

it("rejects malformed socket payloads", () => {
  expect(parseNotification({ ...notification, id: -1 })).toBeNull();
  expect(
    parseNotification({ ...notification, createdAt: "invalid" }),
  ).toBeNull();
  expect(parseNotification({ ...notification, content: {} })).toBeNull();
  expect(parseNotification({ ...notification, read: "false" })).toBeNull();
  expect(parseNotification({ ...notification, id: "1" })?.id).toBe(1);
});

it("deduplicates snapshots and socket events without reverting a successful read", () => {
  const store = useNotificationStore.getState();
  store.merge([notification]);
  store.markRead([1]);
  store.merge([notification, notification]);
  expect(useNotificationStore.getState().notifications).toEqual([
    { ...notification, read: true },
  ]);
});

it("retains socket arrivals while merging an older snapshot and clears data on account reset", () => {
  const store = useNotificationStore.getState();
  store.merge([{ ...notification, id: 2, createdAt: "2026-11-17T10:00:00Z" }]);
  store.merge([notification]);
  expect(
    useNotificationStore.getState().notifications.map((item) => item.id),
  ).toEqual([2, 1]);
  store.reset("8:0");
  expect(useNotificationStore.getState().notifications).toEqual([]);
});

it("reopens a repeated incident and ignores delayed snapshots from an earlier occurrence", () => {
  const store = useNotificationStore.getState();
  const first = {
    ...notification,
    occurrences: 1,
    lastOccurredAt: "2026-12-18T10:00:00Z",
  };
  store.merge([first]);
  store.markRead([1]);
  const repeated = {
    ...first,
    occurrences: 2,
    lastOccurredAt: "2026-12-18T11:00:00Z",
  };
  store.merge([repeated]);
  expect(useNotificationStore.getState().notifications[0].read).toBe(false);
  store.merge([{ ...first, read: true }]);
  expect(useNotificationStore.getState().notifications[0]).toEqual(repeated);
});

it("bounds inbox memory and orders incidents by their last occurrence", () => {
  const entries = Array.from({ length: 205 }, (_, i) => ({
    ...notification,
    id: i + 1,
  }));
  useNotificationStore.getState().merge(entries);
  expect(useNotificationStore.getState().notifications).toHaveLength(200);
  useNotificationStore.getState().merge([
    {
      ...notification,
      occurrences: 2,
      lastOccurredAt: "2026-12-18T11:00:00Z",
    },
  ]);
  expect(useNotificationStore.getState().notifications[0].id).toBe(1);
  expect(useNotificationStore.getState().notifications).toHaveLength(200);
});

it("rejects invalid structured metadata and delivery flags", () => {
  for (const extra of [
    { audience: "STAFF" },
    { category: "INVALID" },
    { severity: "fatal" },
    { occurrences: 0 },
    { occurrences: 1.5 },
    { resolvedAt: "invalid" },
    { delivery: { panel: true, toast: "true", sound: false } },
  ]) {
    expect(parseNotification({ ...notification, ...extra })).toBeNull();
  }
  expect(
    parseNotification({
      ...notification,
      audience: "ADMIN",
      category: "INFRASTRUCTURE",
      severity: "warning",
      occurrences: 2,
      delivery: { panel: true, toast: false, sound: false },
    }),
  ).toMatchObject({ audience: "ADMIN", occurrences: 2 });
});

it("reconciles an authorized snapshot without losing concurrent live arrivals", () => {
  const store = useNotificationStore.getState();
  const revoked = { ...notification, id: 2 };
  store.merge([notification, revoked]);
  const baseline = useNotificationStore.getState().notifications;
  const arrival = { ...notification, id: 3 };
  store.merge([arrival]);
  store.reconcile([notification], baseline);
  expect(
    useNotificationStore.getState().notifications.map((item) => item.id),
  ).toEqual([3, 1]);
});

it("does not reopen a recovered incident when a delayed snapshot omits its resolution", () => {
  const store = useNotificationStore.getState();
  const resolvedAt = "2026-12-18T12:00:00Z";
  store.merge([{ ...notification, occurrences: 2, resolvedAt }]);
  store.merge([{ ...notification, occurrences: 2, resolvedAt: null }]);
  expect(useNotificationStore.getState().notifications[0].resolvedAt).toBe(
    resolvedAt,
  );
});
it("preserves shared acknowledgement revisions and resolved incident state across delayed messages", () => {
  const store = useNotificationStore.getState(),
    incident = {
      id: "episode",
      active: true,
      acknowledgedById: 7,
      acknowledgedAt: "2026-12-18T12:00:00Z",
      acknowledgementNote: "Investigating",
      acknowledgementVersion: 2,
    };
  store.merge([{ ...notification, incident }]);
  store.merge([
    {
      ...notification,
      incident: {
        ...incident,
        acknowledgedAt: null,
        acknowledgementVersion: 1,
      },
    },
  ]);
  expect(
    useNotificationStore.getState().notifications[0].incident?.acknowledgedAt,
  ).toBe(incident.acknowledgedAt);
  store.merge([{ ...notification, incident: { ...incident, active: false } }]);
  store.merge([{ ...notification, incident }]);
  expect(
    useNotificationStore.getState().notifications[0].incident?.active,
  ).toBe(false);
  expect(useNotificationStore.getState().notifications[0].read).toBe(
    notification.read,
  );
});
