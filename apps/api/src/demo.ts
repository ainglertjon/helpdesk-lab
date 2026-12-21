// Public demo mode (PUBLIC_DEMO=1 on both services). Anyone can open the site without signing in, so the API
// bounds what a visitor can do:
// - settings and "Load sample data" can't be changed (403);
// - the assistant routes, which are paid model calls, have a per-visitor hourly limit and a site-wide daily cap (429);
// - the sample data is reloaded every night (scheduled in index.ts).
// The counters live in memory: a restart or redeploy resets them. That is fine for one API instance, which is how it's hosted.

export const publicDemo = (env: NodeJS.ProcessEnv = process.env) => env.PUBLIC_DEMO === "1";

export interface DemoLimits {
  /** Assistant requests one visitor may make in any 60 minutes. */
  perVisitorPerHour: number;
  /** Assistant requests the whole site may make per UTC day. */
  perDay: number;
  /** UTC hour (0–23) when the sample data is reloaded. */
  resetHourUtc: number;
}

export const DEFAULT_DEMO_LIMITS: DemoLimits = { perVisitorPerHour: 20, perDay: 150, resetHourUtc: 4 };

const intIn = (value: string | undefined, min: number, max: number, fallback: number) => {
  if (value === undefined || value.trim() === "") return fallback;
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
};

/** Limits from DEMO_ASSIST_PER_VISITOR_HOUR, DEMO_ASSIST_PER_DAY and DEMO_RESET_HOUR_UTC; a missing or invalid value uses the default. */
export function demoLimits(env: NodeJS.ProcessEnv = process.env): DemoLimits {
  const d = DEFAULT_DEMO_LIMITS;
  return {
    perVisitorPerHour: intIn(env.DEMO_ASSIST_PER_VISITOR_HOUR, 0, 10_000, d.perVisitorPerHour),
    perDay: intIn(env.DEMO_ASSIST_PER_DAY, 0, 100_000, d.perDay),
    resetHourUtc: intIn(env.DEMO_RESET_HOUR_UTC, 0, 23, d.resetHourUtc),
  };
}

/** The answer to a settings or "Load sample data" write in the public demo. */
export const DEMO_READ_ONLY = "Settings and sample data can't be changed in the public demo. The data is reloaded every night.";

const HOUR = 60 * 60 * 1000;
const MAX_VISITORS = 10_000;

export type Spend = { ok: true } | { ok: false; message: string };

/** Counts assistant requests: per visitor over the last 60 minutes, and per UTC day for the whole site. */
export class AssistBudget {
  private readonly visitors = new Map<string, number[]>();
  private day = "";
  private used = 0;

  constructor(private readonly limits: Pick<DemoLimits, "perVisitorPerHour" | "perDay">) {}

  /** Takes one request for this visitor if both limits allow it; otherwise takes nothing and says why. */
  take(visitor: string, now = Date.now()): Spend {
    const day = new Date(now).toISOString().slice(0, 10);
    if (day !== this.day) { this.day = day; this.used = 0; }
    if (this.used >= this.limits.perDay) {
      return { ok: false, message: "The public demo's assistant has reached today's limit. It starts again at midnight UTC." };
    }
    const since = now - HOUR;
    const recent = (this.visitors.get(visitor) ?? []).filter((t) => t > since);
    if (recent.length >= this.limits.perVisitorPerHour) {
      const minutes = recent.length ? Math.max(1, Math.ceil((recent[0]! + HOUR - now) / 60_000)) : 60;
      return { ok: false, message: `The public demo allows ${this.limits.perVisitorPerHour} assistant requests an hour. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.` };
    }
    recent.push(now);
    this.visitors.set(visitor, recent);
    this.used += 1;
    if (this.visitors.size > MAX_VISITORS) this.prune(since);
    return { ok: true };
  }

  /** Frees a tenth of the room at once, so a flood of new ids doesn't scan the map on every request. */
  private prune(since: number) {
    const target = Math.floor(MAX_VISITORS * 0.9);
    for (const [k, ts] of this.visitors) if (!ts.some((t) => t > since)) this.visitors.delete(k);
    // Still too many active visitors (a flood of made-up ids): forget the oldest. The daily cap still holds.
    for (const k of this.visitors.keys()) {
      if (this.visitors.size <= target) break;
      this.visitors.delete(k);
    }
  }
}

/** Milliseconds from now until the next reset at hourUtc:00 UTC (always in the future, at most 24 hours). */
export function msUntilReset(now: Date, hourUtc: number): number {
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), hourUtc));
  if (next.getTime() <= now.getTime()) next.setUTCDate(next.getUTCDate() + 1);
  return next.getTime() - now.getTime();
}
