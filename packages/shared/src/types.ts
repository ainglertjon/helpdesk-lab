// Domain vocabulary shared by the API and the web app.

export const TICKET_STATES = ["new", "open", "pending_customer", "pending_third_party", "resolved", "closed", "cancelled"] as const;
export type TicketState = (typeof TICKET_STATES)[number];

export const STATE_LABELS: Record<TicketState, string> = {
  new: "New",
  open: "Open",
  pending_customer: "Pending customer",
  pending_third_party: "Pending third party",
  resolved: "Resolved",
  closed: "Closed",
  cancelled: "Cancelled",
};

/** States that end the ticket's working life. */
export const DONE_STATES: readonly TicketState[] = ["resolved", "closed", "cancelled"];

export const PRIORITIES = ["urgent", "high", "normal", "low"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const TICKET_TYPES = ["question", "incident", "request", "feedback"] as const;
export type TicketType = (typeof TICKET_TYPES)[number];

/** Append-only history. Clocks are computed from these, never stored. */
export type TicketEventType = "created" | "reply_sent" | "note_added" | "state_changed" | "priority_changed" | "workaround_recorded";

export interface TicketEvent {
  type: TicketEventType;
  at: Date;
  /** For state_changed: { from, to }. For priority_changed: { from, to }. */
  detail?: Record<string, unknown>;
}

export interface TicketForClocks {
  priority: Priority;
  type: TicketType;
  createdAt: Date;
  /** When the issue was first known about; may be earlier than createdAt. */
  awareAt: Date | null;
  events: TicketEvent[];
}

// ─── Settings (stored in the database, edited on the Settings page) ───────────

export interface BusinessCalendar {
  /** IANA zone, e.g. "America/Chicago". */
  timeZone: string;
  /** 0 = Sunday … 6 = Saturday. */
  workDays: number[];
  /** "HH:MM" local time. */
  open: string;
  close: string;
  /** "YYYY-MM-DD" local dates with no working hours. */
  holidays: string[];
}

export type ClockStart = "created" | "aware_at";
export type ClockStop = "first_reply" | "workaround" | "resolved";

export interface MetricDef {
  key: string;
  label: string;
  start: ClockStart;
  stop: ClockStop;
  targetMinutes: number;
  /** "business" counts only calendar working minutes; "wall" counts every minute. */
  time: "business" | "wall";
  /** While the ticket sits in one of these states the clock doesn't count. */
  pauseStates: TicketState[];
  /** Percentages at which a warning is due, e.g. [50, 80]. */
  warnAt: number[];
  /** If the ticket is resolved before the stop event, cancel the clock instead of failing it. */
  cancelIfResolvedFirst?: boolean;
}

export interface SlaPolicy {
  id: string;
  name: string;
  /** Empty or missing list = matches everything. */
  match: { priorities?: Priority[]; types?: TicketType[] };
  metrics: MetricDef[];
}

export interface SlaSettings {
  calendar: BusinessCalendar;
  /** Order matters: for each metric key the first matching policy wins. */
  policies: SlaPolicy[];
}

// ─── Computed clock (what the UI shows) ───────────────────────────────────────

export type ClockStatus = "running" | "paused" | "met" | "missed" | "breached" | "cancelled" | "not_started";

export interface ClockView {
  key: string;
  label: string;
  policy: string;
  status: ClockStatus;
  targetMinutes: number;
  elapsedMinutes: number;
  /** elapsed / target, 0–∞. */
  pct: number;
  /** When it will breach if nothing changes; null when stopped, paused or already breached. */
  dueAt: Date | null;
  /** Warning thresholds already passed. */
  warningsPassed: number[];
  time: "business" | "wall";
}
