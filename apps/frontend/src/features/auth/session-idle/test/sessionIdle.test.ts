import { expect, it } from "vitest";
import { sessionIdleDeadline, mergeSessionIdle } from "../sessionIdle.api";
import { isUserActivity } from "../sessionActivity";
const policy = {
  minutes: 15,
  lastActivityAt: "2026-11-19T12:00:00Z",
  serverTime: "2026-11-19T12:10:00Z",
  expiresAt: "2026-11-26T12:00:00Z",
};
it("bases the deadline on server activity while correcting browser clock differences", () => {
  const received = Date.parse("2026-11-19T13:10:00Z");
  expect(sessionIdleDeadline(policy, received)).toBe(
    Date.parse("2026-11-19T13:15:00Z"),
  );
  expect(
    sessionIdleDeadline({ ...policy, minutes: null }, received),
  ).toBeNull();
});
it("counts only trusted interaction in a visible tab", () => {
  expect(isUserActivity({ isTrusted: true }, "visible")).toBe(true);
  expect(isUserActivity({ isTrusted: false }, "visible")).toBe(false);
  expect(isUserActivity({ isTrusted: true }, "hidden")).toBe(false);
});
it("does not overwrite newer confirmed activity with a delayed snapshot", () => {
  const newer = { ...policy, lastActivityAt: "2026-11-19T12:05:00Z" };
  expect(mergeSessionIdle(newer, policy)).toBe(newer);
});
