// Public demo mode (PUBLIC_DEMO=1 on both services). Anyone can open the site without signing in, so the API
// bounds what a visitor can do:
// - settings and "Load sample data" can't be changed (403);
// - the assistant routes, which are paid model calls, have a per-visitor hourly limit and a site-wide daily cap (429),
//   and each request gets a smaller loop (fewer turns, fewer output tokens) and a shorter call transcript;
// - every other write has its own per-visitor hourly limit and site-wide daily cap (429), and bodies are smaller;
// - the sample data is reloaded every night (scheduled in index.ts).
// The counters live in memory: a restart or redeploy resets them. That is fine for one API instance, which is how it's hosted.
import { publicDemo as publicDemoIn } from "@helpdesk-lab/shared";

export { PUBLIC_DEMO_HEADER, VISITOR_HEADER } from "@helpdesk-lab/shared";

/** True only for exactly PUBLIC_DEMO=1 (the rule lives in @helpdesk-lab/shared, shared with the web app). */
export const publicDemo = (env: { PUBLIC_DEMO?: string | undefined } = process.env) => publicDemoIn(env);

export interface DemoLimits {
  /** Assistant requests one visitor may make in any 60 minutes. */
  perVisitorPerHour: number;
  /** Assistant requests the whole site may make per UTC day. */
  perDay: number;
  /** Other writes (any request but GET, HEAD and OPTIONS) one visitor may make in any 60 minutes. */
  writesPerVisitorPerHour: number;
  /** Other writes the whole site may make per UTC day. */
  writesPerDay: number;
  /** UTC hour (0–23) when the sample data is reloaded. */
  resetHourUtc: number;
}

export const DEFAULT_DEMO_LIMITS: DemoLimits = { perVisitorPerHour: 20, perDay: 150, writesPerVisitorPerHour: 120, writesPerDay: 3000, resetHourUtc: 4 };

/** The ticket assistant's loop in the demo: at most this many model turns, each with at most this many output tokens. */
export const DEMO_ASSIST_MAX_TURNS = 6;
export const DEMO_ASSIST_MAX_TOKENS = 8000;
/** The call assistant in the demo analyzes at most this many lines and characters (all lines together). */
export const DEMO_CALL_MAX_LINES = 60;
export const DEMO_CALL_MAX_CHARS = 20_000;
export const DEMO_CALL_TOO_LONG =
  `The public demo analyzes calls up to ${DEMO_CALL_MAX_LINES} lines / ${DEMO_CALL_MAX_CHARS.toLocaleString("en-US")} characters. Clear the call to start again.`;

/** True when a call transcript is over the demo's limits. */
export const callTooLongForDemo = (lines: { text: string }[]) =>
  lines.length > DEMO_CALL_MAX_LINES || lines.reduce((n, l) => n + l.text.length, 0) > DEMO_CALL_MAX_CHARS;

const intIn = (value: string | undefined, min: number, max: number, fallback: number) => {
  if (value === undefined || value.trim() === "") return fallback;
  const n = Number(value);
  return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
};

/**
 * Limits from DEMO_ASSIST_PER_VISITOR_HOUR, DEMO_ASSIST_PER_DAY, DEMO_WRITES_PER_VISITOR_HOUR, DEMO_WRITES_PER_DAY and
 * DEMO_RESET_HOUR_UTC; a missing or invalid value uses the default.
 */
export function demoLimits(env: NodeJS.ProcessEnv = process.env): DemoLimits {
  const d = DEFAULT_DEMO_LIMITS;
  return {
    perVisitorPerHour: intIn(env.DEMO_ASSIST_PER_VISITOR_HOUR, 0, 10_000, d.perVisitorPerHour),
    perDay: intIn(env.DEMO_ASSIST_PER_DAY, 0, 100_000, d.perDay),
    writesPerVisitorPerHour: intIn(env.DEMO_WRITES_PER_VISITOR_HOUR, 0, 100_000, d.writesPerVisitorPerHour),
    writesPerDay: intIn(env.DEMO_WRITES_PER_DAY, 0, 1_000_000, d.writesPerDay),
    resetHourUtc: intIn(env.DEMO_RESET_HOUR_UTC, 0, 23, d.resetHourUtc),
  };
}

/** The answer to a settings or "Load sample data" write in the public demo. */
export const DEMO_READ_ONLY = "Settings and sample data can't be changed in the public demo. The data is reloaded every night.";

/** The answer when the web app runs as a public demo but this API doesn't. */
export const DEMO_MISMATCH = "The web app runs as a public demo, but the API doesn't: set PUBLIC_DEMO=1 on the api service.";

const HOUR = 60 * 60 * 1000;
const MAX_VISITORS = 10_000;

export type Spend = { ok: true } | { ok: false; message: string };

/** What a budget says when it refuses. */
export interface BudgetMessages {
  /** A limit is 0. */
  off: string;
  /** The site-wide daily cap is used up. */
  day: string;
  /** This visitor's hourly limit is used up. */
  hour: (limit: number, minutes: number) => string;
}

const inMinutes = (m: number) => `${m} minute${m === 1 ? "" : "s"}`;

export const ASSIST_MESSAGES: BudgetMessages = {
  off: "The assistant is turned off in the public demo.",
  day: "The public demo's assistant has reached today's limit. It starts again at midnight UTC.",
  hour: (n, m) => `The public demo allows ${n} assistant requests an hour. Try again in ${inMinutes(m)}.`,
};

export const WRITE_MESSAGES: BudgetMessages = {
  off: "Changes are turned off in the public demo.",
  day: "The public demo has reached today's limit for changes. It starts again at midnight UTC.",
  hour: (n, m) => `The public demo allows ${n} changes an hour. Try again in ${inMinutes(m)}.`,
};

/**
 * Counts requests of one kind (assistant requests, or other writes): per visitor over the last 60 minutes, and per
 * UTC day for the whole site.
 */
export class Budget {
  private readonly visitors = new Map<string, number[]>();
  private day = "";
  private used = 0;

  constructor(
    private readonly limits: { perVisitorPerHour: number; perDay: number },
    private readonly messages: BudgetMessages = ASSIST_MESSAGES,
  ) {}

  /** Takes one request for this visitor if both limits allow it; otherwise takes nothing and says why. */
  take(visitor: string, now = Date.now()): Spend {
    if (this.limits.perDay === 0 || this.limits.perVisitorPerHour === 0) return { ok: false, message: this.messages.off };
    const day = new Date(now).toISOString().slice(0, 10);
    if (day !== this.day) { this.day = day; this.used = 0; }
    if (this.used >= this.limits.perDay) return { ok: false, message: this.messages.day };
    const since = now - HOUR;
    const recent = (this.visitors.get(visitor) ?? []).filter((t) => t > since);
    if (recent.length >= this.limits.perVisitorPerHour) {
      const minutes = recent.length ? Math.max(1, Math.ceil((recent[0]! + HOUR - now) / 60_000)) : 60;
      return { ok: false, message: this.messages.hour(this.limits.perVisitorPerHour, minutes) };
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

/** The assistant's budget: a Budget with the assistant's messages. */
export class AssistBudget extends Budget {
  constructor(limits: { perVisitorPerHour: number; perDay: number }) { super(limits, ASSIST_MESSAGES); }
}

/** Milliseconds from now until the next reset at hourUtc:00 UTC (always in the future, at most 24 hours). */
export function msUntilReset(now: Date, hourUtc: number): number {
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), hourUtc));
  if (next.getTime() <= now.getTime()) next.setUTCDate(next.getUTCDate() + 1);
  return next.getTime() - now.getTime();
}
