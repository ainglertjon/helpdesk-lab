// Field service: work orders, their status path and their clocks.
// Work order clocks reuse the ticket clock engine: status changes are replayed as state_changed events.
import { computeClocks } from "./clocks.js";
import { LABELS, type AccountTier, type ClockView, type Priority, type SlaSettings, type TicketEvent } from "./types.js";

export const WORK_ORDER_TYPES = ["repair", "installation", "preventive_maintenance", "calibration", "verification_support"] as const;
export type WorkOrderType = (typeof WORK_ORDER_TYPES)[number];

export const WORK_ORDER_STATUSES = ["new", "scheduled", "dispatched", "en_route", "on_site", "completed", "cancelled"] as const;
export type WorkOrderStatus = (typeof WORK_ORDER_STATUSES)[number];

/** The happy path, in order. */
export const WORK_ORDER_PATH: readonly WorkOrderStatus[] = ["new", "scheduled", "dispatched", "en_route", "on_site", "completed"];

Object.assign(LABELS, {
  repair: "Repair", installation: "Installation", preventive_maintenance: "Preventive maintenance", calibration: "Calibration",
  verification_support: "Lab verification support",
  scheduled: "Scheduled", dispatched: "Dispatched", en_route: "En route", on_site: "On site", completed: "Completed",
});

/** Why a status can't be entered yet, or null if it can. */
export function statusBlocker(to: WorkOrderStatus, wo: { technicianId: string | null; scheduledStart: Date | string | null; resolution?: string | null }): string | null {
  const needsTech = ["scheduled", "dispatched", "en_route", "on_site", "completed"].includes(to);
  if (needsTech && !wo.technicianId) return "Assign a technician first.";
  if (to === "scheduled" && !wo.scheduledStart) return "Set a scheduled start first.";
  if (to === "completed" && !wo.resolution) return "Use Complete work order to record what was done.";
  return null;
}

export interface WorkOrderForClocks {
  priority: Priority;
  createdAt: Date;
  accountTier: AccountTier | null;
  /** Status changes in time order. */
  statusChanges: { to: WorkOrderStatus; at: Date }[];
}

/** On-site and completion clocks for a work order, from settings.workOrderPolicies. */
export function computeWorkOrderClocks(wo: WorkOrderForClocks, now: Date, settings: SlaSettings): ClockView[] {
  const events: TicketEvent[] = wo.statusChanges.map((c) => ({ type: "state_changed", at: c.at, detail: { to: c.to } }));
  // Work order policies match on priority and account tier only; the ticket type is a placeholder.
  return computeClocks(
    { priority: wo.priority, type: "request", createdAt: wo.createdAt, awareAt: null, accountTier: wo.accountTier, events },
    now,
    { ...settings, policies: settings.workOrderPolicies ?? [] },
  );
}
