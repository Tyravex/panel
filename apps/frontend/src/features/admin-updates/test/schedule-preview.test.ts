import { expect, it } from "vitest";
import { DEFAULT_PANEL_UPDATE_SETTINGS } from "@shared/types";
import { scheduleSegments } from "../model/schedule-preview";
it("shows only selected days for a daytime window", () => {
  const settings = {
    ...DEFAULT_PANEL_UPDATE_SETTINGS,
    windowStart: "02:00",
    windowEnd: "04:00",
    updateDays: [1],
  };
  expect(scheduleSegments(settings, 1)).toEqual([
    { start: 120 / 14.4, width: 120 / 14.4 },
  ]);
  expect(scheduleSegments(settings, 2)).toEqual([]);
});
it("carries an overnight Sunday window into Monday, not into the previous day", () => {
  const settings = {
    ...DEFAULT_PANEL_UPDATE_SETTINGS,
    windowStart: "23:00",
    windowEnd: "02:00",
    updateDays: [0],
  };
  expect(scheduleSegments(settings, 0)).toEqual([
    { start: 1380 / 14.4, width: 60 / 14.4 },
  ]);
  expect(scheduleSegments(settings, 1)).toEqual([
    { start: 0, width: 120 / 14.4 },
  ]);
  expect(scheduleSegments(settings, 6)).toEqual([]);
});
it("does not draw a valid installation window for invalid or equal times", () => {
  for (const [windowStart, windowEnd] of [
    ["24:00", "02:00"],
    ["02:00", "02:00"],
    ["02:00", "bad"],
  ])
    expect(
      scheduleSegments(
        { ...DEFAULT_PANEL_UPDATE_SETTINGS, windowStart, windowEnd },
        1,
      ),
    ).toEqual([]);
});
