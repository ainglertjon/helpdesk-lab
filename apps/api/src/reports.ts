// SLA and KPI reports, computed on request from the same tickets, work orders and clocks the app shows.
// Definitions are returned with the numbers so the report page can say exactly what each one means.
import { businessMinutesBetween, localParts, type ClockView } from "@helpdesk-lab/shared";
import { prisma } from "./db.js";
import { listWorkOrders } from "./dispatch.js";
import { getSlaSettings } from "./settings.js";
import { presentMany } from "./tickets.js";

const DONE = new Set(["resolved", "closed", "cancelled"]);
const LIMIT = 5000;

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
};
const pct = (num: number, den: number) => (den ? num / den : null);
const hoursBetween = (a: Date, b: Date) => (b.getTime() - a.getTime()) / 3_600_000;

/** Met / missed tallies for finished clocks; an open breached clock already counts as missed. */
function tally(clocks: Pick<ClockView, "status">[]) {
  const met = clocks.filter((c) => c.status === "met").length;
  const missed = clocks.filter((c) => c.status === "missed" || c.status === "breached").length;
  const open = clocks.filter((c) => c.status === "running" || c.status === "paused").length;
  return { met, missed, open, attainment: pct(met, met + missed) };
}

export async function report(days: number) {
  const now = new Date();
  const since = new Date(now.getTime() - days * 86_400_000);
  const [settings, tickets, allOpen, workOrders, technicians] = await Promise.all([
    getSlaSettings(),
    presentMany({ createdAt: { gte: since } }, LIMIT),
    presentMany({ state: { notIn: [...DONE] } }, LIMIT),
    listWorkOrders({ createdAt: { gte: since } }, LIMIT),
    prisma.technician.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
  ]);
  const tz = settings.calendar.timeZone;

  // ── Volume: created vs resolved per bucket (day for ≤31 days, else week) ──
  const weekly = days > 31;
  const bucketOf = (d: Date) => {
    const p = localParts(d, tz);
    const day = new Date(Date.UTC(p.y, p.m - 1, p.d));
    if (weekly) day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7)); // Monday
    return day.toISOString().slice(0, 10);
  };
  const buckets: string[] = [];
  for (let t = new Date(since); t <= now; t = new Date(t.getTime() + (weekly ? 7 : 1) * 86_400_000)) {
    const b = bucketOf(t);
    if (!buckets.includes(b)) buckets.push(b);
  }
  const nowBucket = bucketOf(now);
  if (!buckets.includes(nowBucket)) buckets.push(nowBucket);
  const resolvedEvents = await prisma.ticketEvent.findMany({ where: { type: "state_changed", at: { gte: since } }, select: { at: true, detail: true, ticketId: true } });
  const resolvedAt = resolvedEvents.filter((e) => (e.detail as { to?: string } | null)?.to === "resolved");
  const volume = buckets.map((b) => ({
    bucket: b,
    created: tickets.filter((t) => bucketOf(t.createdAt) === b).length,
    resolved: resolvedAt.filter((e) => bucketOf(e.at) === b).length,
  }));

  // ── SLA attainment by milestone (clocks of tickets created in range) ──
  const byMilestone = new Map<string, ClockView[]>();
  for (const t of tickets) for (const c of t.clocks) byMilestone.set(c.label, [...(byMilestone.get(c.label) ?? []), c]);
  const sla = [...byMilestone.entries()].map(([label, cs]) => ({ label, ...tally(cs) })).sort((a, b) => a.label.localeCompare(b.label));
  const allTicketClocks = tickets.flatMap((t) => t.clocks);

  // ── Response and resolution times (actual wall-clock hours) ──
  const firstReply = tickets.map((t) => {
    const e = t.events.find((x) => x.type === "reply_sent");
    return e ? hoursBetween(t.createdAt, e.at) : null;
  }).filter((x): x is number => x !== null);
  const resolution = tickets.map((t) => {
    const e = t.events.find((x) => x.type === "state_changed" && (x.detail as { to?: string } | null)?.to === "resolved");
    return e ? hoursBetween(t.createdAt, e.at) : null;
  }).filter((x): x is number => x !== null);

  // ── Complaints and regulatory reporting ──
  const complaints = tickets.filter((t) => t.assessment.complaint === "complaint");
  const decided = tickets.filter((t) => t.assessment.complaint !== "not_assessed");
  const decisionClocks = tally(tickets.flatMap((t) => t.clocks.filter((c) => c.key === "complaint_decision")));
  const reportClocks = (key: string) => tally(tickets.flatMap((t) => t.clocks.filter((c) => c.key === key)));
  const regulatory = {
    complaints: complaints.length,
    complaintRate: pct(complaints.length, tickets.length),
    decided: decided.length,
    awaitingDecision: allOpen.filter((t) => t.clocks.some((c) => c.key === "complaint_decision" && (c.status === "running" || c.status === "breached"))).length,
    decisionOnTime: decisionClocks,
    mdrReportable: tickets.filter((t) => t.assessment.mdr.startsWith("reportable")).length,
    ivdrReportable: tickets.filter((t) => !["not_applicable", "not_assessed", "not_reportable"].includes(t.assessment.ivdr)).length,
    mdr: reportClocks("mdr_report"),
    ivdr: reportClocks("ivdr_report"),
    patientImpact: Object.entries(complaints.reduce<Record<string, number>>((m, t) => ({ ...m, [t.assessment.patientImpact]: (m[t.assessment.patientImpact] ?? 0) + 1 }), {}))
      .map(([impact, count]) => ({ impact, count })).sort((a, b) => b.count - a.count),
  };

  // ── Field service ──
  const live = workOrders.filter((w) => w.status !== "cancelled");
  const onsiteHours = live.map((w) => {
    const e = w.events.find((x) => x.type === "status_changed" && ["on_site", "completed"].includes((x.detail as { to?: string } | null)?.to ?? ""));
    return e ? hoursBetween(w.createdAt, e.at) : null;
  }).filter((x): x is number => x !== null);
  // First-time fix: of tickets whose field work is done, the share needing exactly one work order.
  const woByTicket = new Map<string, typeof live>();
  for (const w of live) if (w.ticketId) woByTicket.set(w.ticketId, [...(woByTicket.get(w.ticketId) ?? []), w]);
  const fixedTickets = [...woByTicket.values()].filter((ws) => ws.some((w) => w.status === "completed"));
  const availableHours = businessMinutesBetween(since, now, settings.calendar) / 60;
  const field = {
    created: live.length,
    completed: live.filter((w) => w.status === "completed").length,
    open: live.filter((w) => w.status !== "completed").length,
    onsite: tally(live.flatMap((w) => w.clocks.filter((c) => c.key === "onsite"))),
    completion: tally(live.flatMap((w) => w.clocks.filter((c) => c.key === "completion"))),
    medianHoursToOnsite: median(onsiteHours),
    firstTimeFix: pct(fixedTickets.filter((ws) => ws.length === 1).length, fixedTickets.length),
    fixedTickets: fixedTickets.length,
    skillGaps: live.filter((w) => w.skillGap).length,
    availableHours,
    technicians: technicians.map((t) => {
      const mine = live.filter((w) => w.technician?.id === t.id);
      const scheduledHours = mine.reduce((h, w) => {
        if (!w.scheduledStart || !w.scheduledEnd) return h;
        const a = Math.max(w.scheduledStart.getTime(), since.getTime());
        const b = Math.min(w.scheduledEnd.getTime(), now.getTime());
        return b > a ? h + (b - a) / 3_600_000 : h;
      }, 0);
      return {
        id: t.id, name: t.name,
        assigned: mine.length,
        completed: mine.filter((w) => w.status === "completed").length,
        scheduledHours,
        utilization: pct(scheduledHours, availableHours),
        onsite: tally(mine.flatMap((w) => w.clocks.filter((c) => c.key === "onsite"))),
      };
    }),
  };

  // ── Instruments and accounts ──
  const assetRows = new Map<string, { id: string; label: string; status: string; tickets: number; complaints: number; workOrders: number }>();
  for (const t of tickets) {
    if (!t.asset) continue;
    const r = assetRows.get(t.asset.id) ?? { id: t.asset.id, label: `${t.asset.model} · ${t.asset.serialNumber}`, status: t.asset.status, tickets: 0, complaints: 0, workOrders: 0 };
    r.tickets += 1;
    if (t.assessment.complaint === "complaint") r.complaints += 1;
    assetRows.set(t.asset.id, r);
  }
  for (const w of live) if (w.asset && assetRows.has(w.asset.id)) assetRows.get(w.asset.id)!.workOrders += 1;
  const instruments = {
    downNow: await prisma.asset.count({ where: { status: "down" } }),
    degradedNow: await prisma.asset.count({ where: { status: "degraded" } }),
    top: [...assetRows.values()].sort((a, b) => b.tickets - a.tickets || b.complaints - a.complaints).slice(0, 8),
  };
  const accountRows = new Map<string, { id: string; name: string; tier: string; tickets: number; open: number; complaints: number; clocks: ClockView[] }>();
  for (const t of tickets) {
    if (!t.account) continue;
    const r = accountRows.get(t.account.id) ?? { id: t.account.id, name: t.account.name, tier: t.account.tier, tickets: 0, open: 0, complaints: 0, clocks: [] };
    r.tickets += 1;
    if (!DONE.has(t.state)) r.open += 1;
    if (t.assessment.complaint === "complaint") r.complaints += 1;
    r.clocks.push(...t.clocks);
    accountRows.set(t.account.id, r);
  }
  const accounts = [...accountRows.values()].map(({ clocks, ...r }) => ({ ...r, attainment: tally(clocks).attainment })).sort((a, b) => b.tickets - a.tickets);

  return {
    days, since, now, timeZone: tz, weekly,
    tickets: {
      created: tickets.length,
      resolved: resolvedAt.length,
      backlog: allOpen.length,
      breachedOpen: allOpen.filter((t) => t.clocks.some((c) => c.status === "breached")).length,
      attainment: tally(allTicketClocks),
      medianHoursToFirstReply: median(firstReply),
      medianHoursToResolution: median(resolution),
      byType: Object.entries(tickets.reduce<Record<string, number>>((m, t) => ({ ...m, [t.type]: (m[t.type] ?? 0) + 1 }), {})).map(([type, count]) => ({ type, count })),
      byPriority: Object.entries(tickets.reduce<Record<string, number>>((m, t) => ({ ...m, [t.priority]: (m[t.priority] ?? 0) + 1 }), {})).map(([priority, count]) => ({ priority, count })),
    },
    volume, sla, regulatory, field, instruments, accounts,
  };
}
