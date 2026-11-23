import { describe, expect, it } from "vitest";
import { scheduleDateToUtc } from "../scheduleDates";

describe("One-shot schedule dates", () => {
  it("converts the selected IANA zone to an explicit UTC instant", () =>
    expect(scheduleDateToUtc("2026-11-18T04:00", "Europe/Warsaw")).toBe(
      "2026-11-18T03:00:00.000Z",
    ));
  it("rejects nonexistent daylight-saving minutes", () =>
    expect(() =>
      scheduleDateToUtc("2027-03-28T02:30", "Europe/Warsaw"),
    ).toThrow());
  it("selects the first repeated autumn minute", () =>
    expect(scheduleDateToUtc("2027-10-31T02:30", "Europe/Warsaw")).toBe(
      "2027-10-31T00:30:00.000Z",
    ));
});
