import { expect, it } from "vitest";
import { servicePowerState, visiblePowerActions } from "../servicePowerState";

it("does not infer a stopped process from missing telemetry", () => {
  expect(servicePowerState()).toBe("unknown");
  expect(visiblePowerActions("unknown")).toEqual(["START", "STOP"]);
});

it("shows only valid primary actions for confirmed runtime states", () => {
  expect(visiblePowerActions(servicePowerState(false))).toEqual(["START"]);
  expect(visiblePowerActions(servicePowerState(true))).toEqual([
    "STOP",
    "RESTART",
  ]);
});

it.each([
  ["START", "starting"],
  ["STOP", "stopping"],
  ["KILL", "stopping"],
  ["RESTART", "restarting"],
  ["INSTALL", "busy"],
])("gives active %s precedence over previous telemetry", (type, expected) => {
  expect(servicePowerState(false, { type, status: "RUNNING" })).toBe(expected);
});

it("distinguishes queued and uncertain commands from running operations", () => {
  expect(servicePowerState(true, { type: "STOP", status: "PENDING" })).toBe(
    "queued",
  );
  expect(
    servicePowerState(false, {
      type: "START",
      status: "RUNNING",
      outcomeUnknown: true,
    }),
  ).toBe("unknown");
});
