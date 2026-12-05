import { describe, expect, it } from "vitest";
import { addBusinessMinutes, businessMinutesBetween } from "./calendar.js";
import type { BusinessCalendar } from "./types.js";

const cal: BusinessCalendar = { timeZone: "America/Denver", workDays: [1, 2, 3, 4, 5], open: "09:00", close: "18:00", holidays: ["2026-12-25"] };
// Denver is UTC-7 in December (MST).
const mst = (s: string) => new Date(`${s}-07:00`);

describe("business calendar", () => {
  it("counts only working hours inside one day", () => {
    expect(businessMinutesBetween(mst("2026-12-07T08:00"), mst("2026-12-07T10:30"), cal)).toBe(90);
  });

  it("skips nights and weekends", () => {
    // Fri 17:00 → Mon 10:00 = 60 (Fri) + 60 (Mon)
    expect(businessMinutesBetween(mst("2026-12-04T17:00"), mst("2026-12-07T10:00"), cal)).toBe(120);
  });

  it("skips holidays", () => {
    // Thu 24 Dec 17:00 → Mon 28 Dec 10:00; Fri 25 is a holiday
    expect(businessMinutesBetween(mst("2026-12-24T17:00"), mst("2026-12-28T10:00"), cal)).toBe(120);
  });

  it("adds minutes across a weekend", () => {
    expect(addBusinessMinutes(mst("2026-12-04T17:00"), 120, cal).toISOString()).toBe(mst("2026-12-07T10:00").toISOString());
  });

  it("starts counting at opening time when created out of hours", () => {
    expect(addBusinessMinutes(mst("2026-12-07T06:00"), 30, cal).toISOString()).toBe(mst("2026-12-07T09:30").toISOString());
  });

  it("handles the DST change", () => {
    // Denver moves to MDT (UTC-6) on 8 Mar 2026. Fri 6 Mar 17:00 MST → Mon 9 Mar 10:00 MDT = 120 minutes.
    expect(businessMinutesBetween(new Date("2026-03-06T17:00-07:00"), new Date("2026-03-09T10:00-06:00"), cal)).toBe(120);
  });
});
