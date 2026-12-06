import { describe, expect, it } from "vitest";
import { computeClocks, resolveMetrics } from "./clocks.js";
import { DEFAULT_SLA_SETTINGS } from "./defaults.js";
import { DEFAULT_REFERENCE_SETTINGS } from "./references.js";
import { parseComplaintSettings, parseReferenceSettings, parseSlaSettings } from "./settings-schema.js";
import { DEFAULT_COMPLAINT_SETTINGS, firedTriggers, suggestDecision } from "./complaint.js";
import { computeWorkOrderClocks, statusBlocker, type WorkOrderForClocks } from "./dispatch.js";

it("default SLA settings pass their own validation", () => {
  expect(() => parseSlaSettings(DEFAULT_SLA_SETTINGS)).not.toThrow();
});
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

  it("account tier selects tier policies, and no account never matches them", () => {
    const ent = resolveMetrics(DEFAULT_SLA_SETTINGS.policies, { priority: "normal", type: "question", accountTier: "enterprise" });
    expect(ent.find((w) => w.metric.key === "first_reply")?.policy.id).toBe("enterprise");
    const none = resolveMetrics(DEFAULT_SLA_SETTINGS.policies, { priority: "normal", type: "question", accountTier: null });
    expect(none.find((w) => w.metric.key === "first_reply")?.policy.id).toBe("standard");
  });
});

describe("regulatory reporting clocks", () => {
  const aware = mst("2026-12-01T10:00");
  const reportable = (over: Partial<TicketForClocks> = {}) => ticket({
    type: "incident", awareAt: aware, createdAt: mst("2026-12-02T09:00"),
    assessment: { complaint: "complaint", patientImpact: "erroneous_result_reported", mdr: "reportable_30_day", ivdr: "serious_incident_15_day" },
    ...over,
  });

  it("only appear once a reportable decision is made, and count calendar days from awareness", () => {
    expect(clock(ticket({ type: "incident", awareAt: aware }), mst("2026-12-05T10:00"), "mdr_report")).toBeUndefined();
    const c = clock(reportable(), mst("2026-12-05T10:00"), "mdr_report");
    expect(c?.label).toBe("FDA MDR (30 calendar days)");
    expect(c?.elapsedMinutes).toBe(4 * 24 * 60);
    expect(c?.dueAt?.toISOString()).toBe(mst("2026-12-31T10:00").toISOString());
    expect(clock(reportable(), mst("2026-12-05T10:00"), "ivdr_report")?.dueAt?.toISOString()).toBe(mst("2026-12-16T10:00").toISOString());
  });

  it("stop when that regime's report is submitted, and keep running after the ticket is resolved", () => {
    const events = [
      { type: "state_changed" as const, at: mst("2026-12-03T09:00"), detail: { from: "open", to: "resolved" } },
      { type: "report_submitted" as const, at: mst("2026-12-10T09:00"), detail: { regime: "mdr" } },
    ];
    const t = reportable({ events });
    expect(clock(t, mst("2026-12-12T09:00"), "mdr_report")?.status).toBe("met");
    expect(clock(t, mst("2026-12-12T09:00"), "ivdr_report")?.status).toBe("running");
  });

  it("complaint decision clock stops on a decision, not on 'not assessed'", () => {
    const t = ticket({ type: "incident", awareAt: aware, events: [
      { type: "complaint_decided", at: mst("2026-12-01T11:00"), detail: { from: "not_assessed", to: "not_assessed" } },
      { type: "complaint_decided", at: mst("2026-12-01T15:00"), detail: { from: "not_assessed", to: "complaint" } },
    ] });
    const c = clock(t, mst("2026-12-02T09:00"), "complaint_decision");
    expect(c?.status).toBe("met");
    expect(c?.elapsedMinutes).toBe(5 * 60);
  });
});

describe("work order clocks", () => {
  const created = mst("2026-12-07T09:00"); // Monday
  const wo = (over: Partial<WorkOrderForClocks> = {}): WorkOrderForClocks => ({ priority: "normal", createdAt: created, accountTier: null, statusChanges: [], ...over });
  const get = (w: WorkOrderForClocks, now: Date, key: string) => computeWorkOrderClocks(w, now, DEFAULT_SLA_SETTINGS).find((c) => c.key === key);

  it("urgent work orders need a technician on site within 8 wall-clock hours", () => {
    const c = get(wo({ priority: "urgent" }), mst("2026-12-07T13:00"), "onsite");
    expect(c?.policy).toBe("Urgent field response");
    expect(c?.dueAt?.toISOString()).toBe(mst("2026-12-07T17:00").toISOString());
  });

  it("enterprise accounts get next business day; on site stops the clock", () => {
    const w = wo({ accountTier: "enterprise", statusChanges: [{ to: "scheduled", at: mst("2026-12-07T10:00") }, { to: "on_site", at: mst("2026-12-08T09:00") }] });
    const c = get(w, mst("2026-12-09T09:00"), "onsite");
    expect(c?.policy).toBe("Enterprise next business day");
    expect(c?.status).toBe("met");
    expect(c?.elapsedMinutes).toBe(9 * 60); // Mon 09:00–18:00, nothing overnight
    const late = get({ ...w, statusChanges: [{ to: "on_site", at: mst("2026-12-08T10:00") }] }, mst("2026-12-09T09:00"), "onsite");
    expect(late?.status).toBe("missed");
  });

  it("status rules: scheduling needs a technician and a start", () => {
    expect(statusBlocker("scheduled", { technicianId: null, scheduledStart: null })).toMatch(/technician/);
    expect(statusBlocker("scheduled", { technicianId: "t1", scheduledStart: null })).toMatch(/start/);
    expect(statusBlocker("dispatched", { technicianId: "t1", scheduledStart: null })).toBeNull();
  });
});

describe("complaint screening", () => {
  const s = DEFAULT_COMPLAINT_SETTINGS;
  it("suggests a complaint for an alleged deficiency in a released device, or a performance-affecting service", () => {
    expect(suggestDecision({ deficiency: "yes", released: "yes" }, s)).toBe("complaint");
    expect(suggestDecision({ service: "yes" }, s)).toBe("complaint");
    expect(suggestDecision({ deficiency: "yes", released: "unknown" }, s)).toBe("needs_information");
  });
  it("information-only is not a complaint unless a deficiency is also alleged", () => {
    expect(suggestDecision({ information_only: "yes", deficiency: "no" }, s)).toBe("not_complaint");
    expect(suggestDecision({ information_only: "yes", deficiency: "yes", released: "no" }, s)).toBe("needs_information");
    expect(suggestDecision({ deficiency: "no", released: "yes", service: "no", information_only: "no" }, s)).toBe("not_complaint");
  });
  it("hard triggers fire from manual ticks, patient impact and repeats", () => {
    expect(firedTriggers({ patientImpact: "erroneous_result_reported", manualTriggers: [] }, s, { repeat: false })).toEqual(["erroneous_result_reported"]);
    expect(firedTriggers({ patientImpact: "none", manualTriggers: ["customer_says_complaint"] }, s, { repeat: true })).toEqual(["customer_says_complaint", "repeat_on_instrument"]);
    expect(firedTriggers({ patientImpact: "unknown" }, s, { repeat: false })).toEqual([]);
  });
  it("default complaint settings are valid", () => {
    expect(() => parseComplaintSettings(DEFAULT_COMPLAINT_SETTINGS)).not.toThrow();
  });
  it("a complaint gets a reportability decision clock that stops on the MDR decision", () => {
    const t = ticket({ type: "incident", awareAt: mst("2026-12-07T09:00"),
      assessment: { complaint: "complaint", patientImpact: "none", mdr: "not_reportable", ivdr: "not_applicable" },
      events: [{ type: "reportability_set", at: mst("2026-12-07T15:00"), detail: { regime: "mdr", from: "not_assessed", to: "not_reportable" } }] });
    const c = clock(t, mst("2026-12-08T09:00"), "reportability_decision");
    expect(c?.status).toBe("met");
    expect(c?.elapsedMinutes).toBe(6 * 60);
  });
});

describe("reference settings", () => {
  it("defaults are valid, and unknown ids are rejected", () => {
    expect(() => parseReferenceSettings(DEFAULT_REFERENCE_SETTINGS)).not.toThrow();
    const bad = { ...DEFAULT_REFERENCE_SETTINGS, fields: { "ticket.x": ["nope"] } };
    expect(() => parseReferenceSettings(bad)).toThrow(/Unknown reference id/);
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
