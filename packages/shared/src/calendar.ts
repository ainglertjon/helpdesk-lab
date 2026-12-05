// Business-time arithmetic over a BusinessCalendar, time-zone aware (DST included) via Intl.
import type { BusinessCalendar } from "./types.js";

const MINUTE = 60_000;
const MAX_DAYS = 3660; // safety stop for loops over days (about 10 years)

interface LocalDate { y: number; m: number; d: number }

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = fmtCache.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
    });
    fmtCache.set(timeZone, f);
  }
  return f;
}

/** Wall-clock parts of an instant in a zone. */
export function localParts(at: Date, timeZone: string) {
  const parts = Object.fromEntries(formatter(timeZone).formatToParts(at).map((p) => [p.type, p.value]));
  return { y: Number(parts.year), m: Number(parts.month), d: Number(parts.day), h: Number(parts.hour), mi: Number(parts.minute), s: Number(parts.second) };
}

/** Offset (ms) of the zone at an instant: local wall time minus UTC. */
function offsetAt(ms: number, timeZone: string): number {
  const p = localParts(new Date(ms), timeZone);
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - (ms - (ms % 1000));
}

/** The instant at which the zone's wall clock reads y-m-d h:mi. */
export function zonedInstant(y: number, m: number, d: number, h: number, mi: number, timeZone: string): Date {
  const guess = Date.UTC(y, m - 1, d, h, mi);
  let ms = guess - offsetAt(guess, timeZone);
  const corrected = guess - offsetAt(ms, timeZone);
  if (corrected !== ms) ms = corrected;
  return new Date(ms);
}

function hhmm(s: string): [number, number] {
  const [h, m] = s.split(":").map(Number);
  return [h ?? 0, m ?? 0];
}

const iso = ({ y, m, d }: LocalDate) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

function nextDay({ y, m, d }: LocalDate): LocalDate {
  const t = new Date(Date.UTC(y, m - 1, d + 1));
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

/** The working window of one local date, or null on a non-working day. */
export function workingWindow(day: LocalDate, cal: BusinessCalendar): { start: Date; end: Date } | null {
  const weekday = new Date(Date.UTC(day.y, day.m - 1, day.d)).getUTCDay();
  if (!cal.workDays.includes(weekday) || cal.holidays.includes(iso(day))) return null;
  const [oh, om] = hhmm(cal.open);
  const [ch, cm] = hhmm(cal.close);
  const start = zonedInstant(day.y, day.m, day.d, oh, om, cal.timeZone);
  const end = zonedInstant(day.y, day.m, day.d, ch, cm, cal.timeZone);
  return end > start ? { start, end } : null;
}

/** Working minutes between two instants (0 if b <= a). */
export function businessMinutesBetween(a: Date, b: Date, cal: BusinessCalendar): number {
  if (b <= a) return 0;
  const p = localParts(a, cal.timeZone);
  let day: LocalDate = { y: p.y, m: p.m, d: p.d };
  let total = 0;
  for (let i = 0; i < MAX_DAYS; i++) {
    const w = workingWindow(day, cal);
    if (w) {
      if (w.start >= b) break;
      const from = Math.max(w.start.getTime(), a.getTime());
      const to = Math.min(w.end.getTime(), b.getTime());
      if (to > from) total += (to - from) / MINUTE;
    } else if (zonedInstant(day.y, day.m, day.d, 0, 0, cal.timeZone) >= b) {
      break;
    }
    day = nextDay(day);
  }
  return total;
}

/** The instant reached after counting `minutes` working minutes from `start`. */
export function addBusinessMinutes(start: Date, minutes: number, cal: BusinessCalendar): Date {
  if (minutes <= 0) return start;
  const p = localParts(start, cal.timeZone);
  let day: LocalDate = { y: p.y, m: p.m, d: p.d };
  let remaining = minutes;
  for (let i = 0; i < MAX_DAYS; i++) {
    const w = workingWindow(day, cal);
    if (w && w.end > start) {
      const from = Math.max(w.start.getTime(), start.getTime());
      const available = (w.end.getTime() - from) / MINUTE;
      if (remaining <= available) return new Date(from + remaining * MINUTE);
      remaining -= available;
    }
    day = nextDay(day);
  }
  throw new Error("Business calendar has no working time in range; check work days and hours.");
}

export function minutesBetween(a: Date, b: Date, time: "business" | "wall", cal: BusinessCalendar): number {
  if (time === "wall") return Math.max(0, (b.getTime() - a.getTime()) / MINUTE);
  return businessMinutesBetween(a, b, cal);
}

export function addMinutes(start: Date, minutes: number, time: "business" | "wall", cal: BusinessCalendar): Date {
  return time === "wall" ? new Date(start.getTime() + minutes * MINUTE) : addBusinessMinutes(start, minutes, cal);
}
