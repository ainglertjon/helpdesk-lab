// Clocks are computed from the ticket's event log on every read: change a policy in Settings and every
// ticket's clocks follow at once. No clock rows, no background jobs.
import { addMinutes, minutesBetween } from "./calendar.js";
import { DEFAULT_ASSESSMENT, type ClockView, type MetricDef, type SlaPolicy, type SlaSettings, type TicketEvent, type TicketForClocks, type TicketState } from "./types.js";

/** For each metric key, the first policy (in list order) whose match holds wins. */
export function resolveMetrics(policies: SlaPolicy[], ticket: Pick<TicketForClocks, "priority" | "type" | "accountTier" | "assessment">): { policy: SlaPolicy; metric: MetricDef }[] {
  const won = new Map<string, { policy: SlaPolicy; metric: MetricDef }>();
  const a = ticket.assessment ?? DEFAULT_ASSESSMENT;
  for (const policy of policies) {
    const { priorities, types, tiers, assessment } = policy.match;
    if (priorities?.length && !priorities.includes(ticket.priority)) continue;
    if (types?.length && !types.includes(ticket.type)) continue;
    if (tiers?.length && !(ticket.accountTier && tiers.includes(ticket.accountTier))) continue;
    if (assessment?.complaint?.length && !assessment.complaint.includes(a.complaint)) continue;
    if (assessment?.mdr?.length && !assessment.mdr.includes(a.mdr)) continue;
    if (assessment?.ivdr?.length && !assessment.ivdr.includes(a.ivdr)) continue;
    for (const metric of policy.metrics) if (!won.has(metric.key)) won.set(metric.key, { policy, metric });
  }
  return [...won.values()];
}

function isStop(metric: MetricDef, e: TicketEvent): boolean {
  if (metric.stop === "first_reply") return e.type === "reply_sent";
  if (metric.stop === "complaint_decided") return e.type === "complaint_decided" && e.detail?.to !== "not_assessed";
  // Reportability is decided once the MDR decision moves off "not assessed".
  if (metric.stop === "reportability_decided") return e.type === "reportability_set" && e.detail?.regime === "mdr" && e.detail?.to !== "not_assessed";
  if (metric.stop === "mdr_submitted") return e.type === "report_submitted" && e.detail?.regime === "mdr";
  if (metric.stop === "ivdr_submitted") return e.type === "report_submitted" && e.detail?.regime === "ivdr";
  if (metric.stop === "on_site") return e.type === "state_changed" && (e.detail?.to === "on_site" || e.detail?.to === "completed");
  if (metric.stop === "completed") return e.type === "state_changed" && e.detail?.to === "completed";
  if (metric.stop === "workaround") return e.type === "workaround_recorded" || (e.type === "state_changed" && toState(e) === "resolved");
  return e.type === "state_changed" && (toState(e) === "resolved" || toState(e) === "closed");
}

const toState = (e: TicketEvent) => (e.detail?.to as TicketState | undefined) ?? null;

export function computeClock(metric: MetricDef, policyName: string, ticket: TicketForClocks, now: Date, settings: SlaSettings): ClockView {
  const cal = settings.calendar;
  const startAt = metric.start === "aware_at" ? (ticket.awareAt ?? ticket.createdAt) : ticket.createdAt;
  const base = { key: metric.key, label: metric.label, policy: policyName, targetMinutes: metric.targetMinutes, time: metric.time };
  const events = [...ticket.events].sort((a, b) => a.at.getTime() - b.at.getTime());

  let state: TicketState = "new";
  let elapsed = 0;
  let cursor = startAt;
  let outcome: "stopped" | "cancelled" | null = null;
  const paused = () => metric.pauseStates.includes(state);

  if (startAt > now) return { ...base, status: "not_started", elapsedMinutes: 0, pct: 0, dueAt: null, warningsPassed: [] };

  for (const e of events) {
    if (e.at > now) break;
    if (e.at > cursor) {
      if (!paused()) elapsed += minutesBetween(cursor, e.at, metric.time, cal);
      cursor = e.at;
    }
    if (isStop(metric, e)) { outcome = "stopped"; break; }
    if (e.type === "state_changed") {
      const to = toState(e);
      if (to === "cancelled") { outcome = "cancelled"; break; }
      if (metric.cancelIfResolvedFirst && (to === "resolved" || to === "closed")) { outcome = "cancelled"; break; }
      if (to) state = to;
    }
  }
  if (!outcome && now > cursor && !paused()) elapsed += minutesBetween(cursor, now, metric.time, cal);

  const target = metric.targetMinutes;
  const pct = target > 0 ? elapsed / target : 0;
  const warningsPassed = metric.warnAt.filter((w) => pct * 100 >= w);

  if (outcome === "cancelled") return { ...base, status: "cancelled", elapsedMinutes: elapsed, pct, dueAt: null, warningsPassed };
  if (outcome === "stopped") return { ...base, status: elapsed <= target ? "met" : "missed", elapsedMinutes: elapsed, pct, dueAt: null, warningsPassed };
  if (elapsed >= target) return { ...base, status: "breached", elapsedMinutes: elapsed, pct, dueAt: null, warningsPassed };
  if (paused()) return { ...base, status: "paused", elapsedMinutes: elapsed, pct, dueAt: null, warningsPassed };
  return { ...base, status: "running", elapsedMinutes: elapsed, pct, dueAt: addMinutes(now, target - elapsed, metric.time, cal), warningsPassed };
}

export function computeClocks(ticket: TicketForClocks, now: Date, settings: SlaSettings): ClockView[] {
  return resolveMetrics(settings.policies, ticket).map(({ policy, metric }) => computeClock(metric, policy.name, ticket, now, settings));
}
