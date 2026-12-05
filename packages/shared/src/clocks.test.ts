import { describe, expect, it } from "vitest";
import { computeClocks, resolveMetrics } from "./clocks.js";
import { DEFAULT_SLA_SETTINGS } from "./defaults.js";
import type { TicketEvent, TicketForClocks } from "./types.js";

const mst = (s: string) => new Date(`${s}-07:00`);
const ticket = (over: Partial<TicketForClocks> & { events?: TicketEvent[] }): TicketForClocks => ({
  priority: "normal", type: "question", createdAt: mst("2026-12-07T09:00"), awareAt: null, events: [], ...over,
});
const clock = (t: TicketForClocks, now: Date, key: string) => computeClocks(t, now, DEFAULT_SLA_SETTINGS).find((c) => c.key === key);

describe("policy resolution", () => {
  it("first matching policy wins per metric key", () => {
    const won = resolveMetrics(DEFAULT_SLA_SETTINGS.policies, { priority: "urgent", type: "question" });
    expect(won.find((w) => w.metric.key === "first_reply")?.policy.id).toBe("urgent");
    // Resolution still comes from the catch-all policy.
    expect(won.find((w) => w.metric.key === "resolution")?.policy.id).toBe("standard");
  });
});

describe("computeClocks", () => {
  it("runs and projects a due time", () => {
    const c = clock(ticket({}), mst("2026-12-07T11:00"), "first_reply");
    expect(c?.status).toBe("running");
    expect(c?.elapsedMinutes).toBe(120);
    expect(c?.dueAt?.toISOString()).toBe(mst("2026-12-07T17:00").toISOString());
    expect(c?.warningsPassed).toEqual([]);
  });

  it("stops on the first reply", () => {
    const c = clock(ticket({ events: [{ type: "reply_sent", at: mst("2026-12-07T10:00") }] }), mst("2026-12-08T12:00"), "first_reply");
    expect(c?.status).toBe("met");
    expect(c?.elapsedMinutes).toBe(60);
  });

  it("cancels first reply when resolved without one", () => {
    const events: TicketEvent[] = [{ type: "state_changed", at: mst("2026-12-07T09:30"), detail: { from: "new", to: "resolved" } }];
    expect(clock(ticket({ events }), mst("2026-12-08T12:00"), "first_reply")?.status).toBe("cancelled");
  });

  it("pauses resolution while pending customer", () => {
    const events: TicketEvent[] = [
      { type: "state_changed", at: mst("2026-12-07T10:00"), detail: { from: "new", to: "pending_customer" } },
      { type: "state_changed", at: mst("2026-12-08T10:00"), detail: { from: "pending_customer", to: "open" } },
    ];
    const c = clock(ticket({ events }), mst("2026-12-08T11:00"), "resolution");
    expect(c?.elapsedMinutes).toBe(120); // 09–10 Mon, 10–11 Tue
  });

  it("starts the incident clock from awareness, even before the ticket existed", () => {
    const t = ticket({ type: "incident", awareAt: mst("2026-12-04T09:00"), createdAt: mst("2026-12-07T09:00") });
    const c = clock(t, mst("2026-12-07T09:00"), "report");
    expect(c?.elapsedMinutes).toBe(540); // all of Friday
    expect(c?.warningsPassed).toEqual([50]);
  });

  it("marks a breach", () => {
    const c = clock(ticket({ priority: "urgent" }), mst("2026-12-07T10:30"), "first_reply");
    expect(c?.status).toBe("breached");
    expect(c?.warningsPassed).toEqual([50, 80]);
  });
});
