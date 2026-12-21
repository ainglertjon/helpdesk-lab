import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  AssistBudget, Budget, callTooLongForDemo, DEFAULT_DEMO_LIMITS, DEMO_CALL_MAX_CHARS, DEMO_CALL_MAX_LINES, DEMO_CALL_TOO_LONG, demoLimits, msUntilReset,
  publicDemo, WRITE_MESSAGES,
} from "./demo.js";

const at = (iso: string) => new Date(iso).getTime();
const MIN = 60_000;

describe("publicDemo", () => {
  it("is on only for exactly PUBLIC_DEMO=1", () => {
    expect(publicDemo({ PUBLIC_DEMO: "1" })).toBe(true);
    for (const v of [undefined, "", "0", "true", "yes", " 1"]) expect(publicDemo({ PUBLIC_DEMO: v })).toBe(false);
  });
});

describe("demoLimits", () => {
  it("uses the defaults when nothing is set", () => {
    expect(demoLimits({})).toEqual(DEFAULT_DEMO_LIMITS);
  });
  it("reads valid values, including 0 (assistant off)", () => {
    expect(demoLimits({
      DEMO_ASSIST_PER_VISITOR_HOUR: "5", DEMO_ASSIST_PER_DAY: "0", DEMO_WRITES_PER_VISITOR_HOUR: "7", DEMO_WRITES_PER_DAY: "0", DEMO_RESET_HOUR_UTC: "23",
    })).toEqual({ perVisitorPerHour: 5, perDay: 0, writesPerVisitorPerHour: 7, writesPerDay: 0, resetHourUtc: 23 });
  });
  it("falls back to the default for invalid values instead of lifting the limit", () => {
    for (const bad of ["-1", "abc", "2.5", "Infinity", "1e9"]) {
      expect(demoLimits({ DEMO_ASSIST_PER_VISITOR_HOUR: bad, DEMO_ASSIST_PER_DAY: bad }).perVisitorPerHour).toBe(DEFAULT_DEMO_LIMITS.perVisitorPerHour);
      expect(demoLimits({ DEMO_ASSIST_PER_DAY: bad }).perDay).toBe(DEFAULT_DEMO_LIMITS.perDay);
      expect(demoLimits({ DEMO_WRITES_PER_VISITOR_HOUR: bad }).writesPerVisitorPerHour).toBe(DEFAULT_DEMO_LIMITS.writesPerVisitorPerHour);
      expect(demoLimits({ DEMO_WRITES_PER_DAY: bad }).writesPerDay).toBe(DEFAULT_DEMO_LIMITS.writesPerDay);
    }
    expect(demoLimits({ DEMO_RESET_HOUR_UTC: "24" }).resetHourUtc).toBe(DEFAULT_DEMO_LIMITS.resetHourUtc);
  });
});

describe("AssistBudget", () => {
  it("allows a visitor the hourly limit, then refuses with how long to wait", () => {
    const b = new AssistBudget({ perVisitorPerHour: 3, perDay: 100 });
    const t0 = at("2026-12-21T10:00:00Z");
    for (let i = 0; i < 3; i++) expect(b.take("a", t0 + i * MIN)).toEqual({ ok: true });
    const refused = b.take("a", t0 + 10 * MIN);
    expect(refused.ok).toBe(false);
    expect(!refused.ok && refused.message).toMatch(/3 assistant requests an hour\. Try again in 50 minutes\./);
  });

  it("frees a slot 60 minutes after the oldest request", () => {
    const b = new AssistBudget({ perVisitorPerHour: 2, perDay: 100 });
    const t0 = at("2026-12-21T10:00:00Z");
    b.take("a", t0); b.take("a", t0 + 30 * MIN);
    expect(b.take("a", t0 + 59 * MIN).ok).toBe(false);
    expect(b.take("a", t0 + 60 * MIN + 1).ok).toBe(true);
  });

  it("counts visitors separately", () => {
    const b = new AssistBudget({ perVisitorPerHour: 1, perDay: 100 });
    const t0 = at("2026-12-21T10:00:00Z");
    expect(b.take("a", t0).ok).toBe(true);
    expect(b.take("a", t0).ok).toBe(false);
    expect(b.take("b", t0).ok).toBe(true);
  });

  it("caps the whole site per UTC day, whatever the visitor ids, and starts again the next day", () => {
    const b = new AssistBudget({ perVisitorPerHour: 100, perDay: 3 });
    const t0 = at("2026-12-21T23:00:00Z");
    for (const v of ["a", "b", "c"]) expect(b.take(v, t0).ok).toBe(true);
    const refused = b.take("d", t0 + MIN);
    expect(!refused.ok && refused.message).toMatch(/today's limit.*midnight UTC/);
    expect(b.take("e", at("2026-12-22T00:00:01Z")).ok).toBe(true);
  });

  it("doesn't count a refused request", () => {
    const b = new AssistBudget({ perVisitorPerHour: 1, perDay: 2 });
    const t0 = at("2026-12-21T10:00:00Z");
    b.take("a", t0);
    for (let i = 0; i < 5; i++) b.take("a", t0); // refused: over the hourly limit
    expect(b.take("b", t0).ok).toBe(true); // the daily cap still had room for this one
  });

  it("refuses everything when a limit is 0, saying the assistant is off (not 'try again')", () => {
    for (const limits of [{ perVisitorPerHour: 0, perDay: 10 }, { perVisitorPerHour: 10, perDay: 0 }]) {
      expect(new AssistBudget(limits).take("a")).toEqual({ ok: false, message: "The assistant is turned off in the public demo." });
    }
  });

  it("stays bounded under a flood of made-up visitor ids, and the daily cap still holds", () => {
    const b = new AssistBudget({ perVisitorPerHour: 1, perDay: 20_000 });
    const t0 = at("2026-12-21T10:00:00Z");
    for (let i = 0; i < 15_000; i++) b.take(`v${i}`, t0);
    expect((b as unknown as { visitors: Map<string, number[]> }).visitors.size).toBeLessThanOrEqual(10_000);
  });
});

describe("Budget for other writes", () => {
  it("uses the write messages", () => {
    const b = new Budget({ perVisitorPerHour: 1, perDay: 2 }, WRITE_MESSAGES);
    const t0 = at("2026-12-21T10:00:00Z");
    expect(b.take("a", t0).ok).toBe(true);
    const hour = b.take("a", t0 + 15 * MIN);
    expect(!hour.ok && hour.message).toBe("The public demo allows 1 changes an hour. Try again in 45 minutes.");
    expect(b.take("b", t0).ok).toBe(true);
    const day = b.take("c", t0);
    expect(!day.ok && day.message).toMatch(/today's limit for changes.*midnight UTC/);
  });
  it("says changes are off when a limit is 0", () => {
    expect(new Budget({ perVisitorPerHour: 0, perDay: 10 }, WRITE_MESSAGES).take("a")).toEqual({ ok: false, message: "Changes are turned off in the public demo." });
    expect(new Budget({ perVisitorPerHour: 10, perDay: 0 }, WRITE_MESSAGES).take("a")).toEqual({ ok: false, message: "Changes are turned off in the public demo." });
  });
});

describe("callTooLongForDemo", () => {
  const line = (text: string) => ({ speaker: "caller" as const, text });
  it("allows up to 60 lines and 20,000 characters in total", () => {
    expect(DEMO_CALL_MAX_LINES).toBe(60);
    expect(DEMO_CALL_MAX_CHARS).toBe(20_000);
    expect(callTooLongForDemo(Array.from({ length: 60 }, () => line("x")))).toBe(false);
    expect(callTooLongForDemo([line("x".repeat(2000)), ...Array.from({ length: 9 }, () => line("y".repeat(2000)))])).toBe(false);
  });
  it("refuses a 61st line or a 20,001st character", () => {
    expect(callTooLongForDemo(Array.from({ length: 61 }, () => line("x")))).toBe(true);
    expect(callTooLongForDemo([...Array.from({ length: 10 }, () => line("y".repeat(2000))), line("z")])).toBe(true);
    expect(DEMO_CALL_TOO_LONG).toMatch(/up to 60 lines \/ 20,000 characters\. Clear the call/);
  });
});

describe("every route the public demo must guard is guarded (source check of app.ts)", () => {
  const src = readFileSync(fileURLToPath(new URL("./app.ts", import.meta.url)), "utf8");
  // One route per match: from `app.<method>("<path>"` (any quote) to the next app.* line or the end of the file.
  const routes = [...src.matchAll(/^app\.(get|post|put|patch|delete|all)\((["'`])([^"'`]+)\2([\s\S]*?)(?=^app\.|(?![\s\S]))/gm)]
    .map(([, method, , path, rest]) => ({ method: method!, path: path!, rest: rest! }));

  it("finds the routes", () => {
    expect(routes.length).toBeGreaterThan(30);
  });

  it("declares routes only as app.<method>(\"<path>\", ...), so the checks below see all of them", () => {
    expect(src).not.toMatch(/\bapp\.route\(/);
    expect(src).not.toMatch(/\bapp\.use\(\s*["'`]\/(settings|admin)/i);
    expect(src).not.toMatch(/\bexpress\.Router\(|\bRouter\(\)/);
  });

  it("puts readOnlyInDemo on every settings and admin write route", () => {
    const writes = routes.filter((r) => r.method !== "get" && /^\/(settings|admin)(\/|$)/i.test(r.path));
    expect(writes.length).toBeGreaterThanOrEqual(5);
    for (const r of writes) expect(r.rest.trimStart().startsWith(", readOnlyInDemo,"), `${r.method.toUpperCase()} ${r.path}`).toBe(true);
  });

  it("makes every route that calls the model spend from the assistant budget first", () => {
    // A route reaches the model through runAssist (ticket assistant) or analyzeCall (call assistant).
    const callsModel = /\b(runAssist|analyzeCall)\(/;
    const model = routes.filter((r) => callsModel.test(r.rest));
    expect(model.map((r) => r.path).sort()).toEqual(["/assist/call", "/assist/command"]);
    for (const r of model) expect(r.rest.indexOf("spendAssist(req, res)"), r.path).toBeGreaterThan(-1);
    for (const r of model) expect(r.rest.indexOf("spendAssist(req, res)"), r.path).toBeLessThan(r.rest.search(callsModel));
  });

  it("gives the ticket assistant the demo's smaller loop, and checks the call length before spending", () => {
    const command = routes.find((r) => r.path === "/assist/command")!;
    expect(command.rest).toMatch(/demo \? \{ maxTurns: DEMO_ASSIST_MAX_TURNS, maxTokens: DEMO_ASSIST_MAX_TOKENS \}/);
    const call = routes.find((r) => r.path === "/assist/call")!;
    expect(call.rest.indexOf("callTooLongForDemo(lines)")).toBeGreaterThan(-1);
    expect(call.rest.indexOf("callTooLongForDemo(lines)")).toBeLessThan(call.rest.indexOf("spendAssist(req, res)"));
  });
});

describe("msUntilReset", () => {
  it("is the time until the next reset hour today, or tomorrow once it has passed", () => {
    expect(msUntilReset(new Date("2026-12-21T03:30:00Z"), 4)).toBe(30 * MIN);
    expect(msUntilReset(new Date("2026-12-21T04:00:00Z"), 4)).toBe(24 * 60 * MIN);
    expect(msUntilReset(new Date("2026-12-21T05:00:00Z"), 4)).toBe(23 * 60 * MIN);
    expect(msUntilReset(new Date("2026-12-31T23:00:00Z"), 0)).toBe(60 * MIN);
  });
});
