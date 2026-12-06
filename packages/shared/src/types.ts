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

// ─── CRM: labs, contacts, instruments (clinical microbiology) ─────────────────

export const ACCOUNT_TIERS = ["standard", "premium", "enterprise"] as const;
export type AccountTier = (typeof ACCOUNT_TIERS)[number];

export const LAB_TYPES = ["hospital_lab", "reference_lab", "public_health_lab", "clinic_lab"] as const;
export type LabType = (typeof LAB_TYPES)[number];

export const CONTACT_ROLES = ["lab_director", "micro_supervisor", "medical_technologist", "biomed_engineer", "quality_manager", "purchasing"] as const;
export type ContactRole = (typeof CONTACT_ROLES)[number];

export const PRODUCT_LINES = ["blood_culture", "id_ast", "maldi_tof", "specimen_processor", "incubator"] as const;
export type ProductLine = (typeof PRODUCT_LINES)[number];

export const ASSET_STATUSES = ["in_service", "degraded", "down", "decommissioned"] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];

export const LABELS: Record<string, string> = {
  standard: "Standard", premium: "Premium", enterprise: "Enterprise",
  hospital_lab: "Hospital laboratory", reference_lab: "Reference laboratory", public_health_lab: "Public health laboratory", clinic_lab: "Clinic laboratory",
  lab_director: "Laboratory director", micro_supervisor: "Microbiology supervisor", medical_technologist: "Medical technologist",
  biomed_engineer: "Biomedical engineer", quality_manager: "Quality manager", purchasing: "Purchasing",
  blood_culture: "Blood culture system", id_ast: "ID/AST analyzer", maldi_tof: "MALDI-TOF MS identification", specimen_processor: "Automated specimen processor", incubator: "Digital plate incubator",
  in_service: "In service", degraded: "Degraded", down: "Down", decommissioned: "Decommissioned",
};

// ─── Complaint & reportability assessment ─────────────────────────────────────

export const COMPLAINT_STATUSES = ["not_assessed", "complaint", "not_complaint"] as const;
export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];

export const PATIENT_IMPACTS = ["unknown", "none", "delayed_result", "erroneous_result_not_reported", "erroneous_result_reported", "serious_injury", "death"] as const;
export type PatientImpact = (typeof PATIENT_IMPACTS)[number];

/** US FDA Medical Device Reporting (21 CFR 803) decision. */
export const MDR_DECISIONS = ["not_assessed", "not_reportable", "reportable_30_day", "reportable_5_day"] as const;
export type MdrDecision = (typeof MDR_DECISIONS)[number];

/** EU IVDR (2017/746) vigilance decision. */
export const IVDR_DECISIONS = ["not_applicable", "not_assessed", "not_reportable", "serious_incident_15_day", "death_or_deterioration_10_day", "public_health_threat_2_day"] as const;
export type IvdrDecision = (typeof IVDR_DECISIONS)[number];

export const REGIMES = ["mdr", "ivdr"] as const;
export type Regime = (typeof REGIMES)[number];

export interface Submission { at: string; reference: string }

/** Current assessment, stored on the ticket. Every change is also an event, so history is kept. */
export interface Assessment {
  complaint: ComplaintStatus;
  patientImpact: PatientImpact;
  mdr: MdrDecision;
  ivdr: IvdrDecision;
  mdrSubmitted?: Submission | null;
  ivdrSubmitted?: Submission | null;
  /** Complaint screening answers, by question id ("yes" | "no" | "unknown"). */
  answers?: Record<string, "yes" | "no" | "unknown">;
  /** Hard triggers an agent ticked (manual kind). */
  manualTriggers?: string[];
  /** All hard triggers that fired at the last change (manual, from patient impact, or repeat). */
  firedTriggers?: string[];
}

export const DEFAULT_ASSESSMENT: Assessment = { complaint: "not_assessed", patientImpact: "unknown", mdr: "not_assessed", ivdr: "not_applicable" };

export const isReportable = (regime: Regime, a: Assessment) =>
  regime === "mdr" ? a.mdr.startsWith("reportable") : !["not_applicable", "not_assessed", "not_reportable"].includes(a.ivdr);

Object.assign(LABELS, {
  not_assessed: "Not assessed", complaint: "Complaint", not_complaint: "Not a complaint",
  unknown: "Unknown", none: "No patient impact", delayed_result: "Delayed result", erroneous_result_not_reported: "Erroneous result, caught before reporting",
  erroneous_result_reported: "Erroneous result reported to clinician", serious_injury: "Serious injury", death: "Death",
  not_reportable: "Not reportable", reportable_30_day: "Reportable: 30-day report", reportable_5_day: "Reportable: 5-day report",
  not_applicable: "Not applicable (not on EU market)", serious_incident_15_day: "Serious incident: 15 days",
  death_or_deterioration_10_day: "Death or unanticipated serious deterioration: 10 days", public_health_threat_2_day: "Serious public health threat: 2 days",
  mdr: "FDA MDR", ivdr: "EU IVDR",
});

/** Append-only history. Clocks are computed from these, never stored. */
export type TicketEventType =
  | "created" | "reply_sent" | "note_added" | "state_changed" | "priority_changed" | "workaround_recorded" | "links_changed"
  | "complaint_decided" | "impact_changed" | "reportability_set" | "report_submitted" | "screening_updated";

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
  /** The linked account's tier; null when the ticket has no account. */
  accountTier?: AccountTier | null;
  /** Current complaint / reportability assessment; defaults when missing. */
  assessment?: Assessment;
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
export type ClockStop =
  | "first_reply" | "workaround" | "resolved" | "complaint_decided" | "mdr_submitted" | "ivdr_submitted" | "reportability_decided"
  // Work orders:
  | "on_site" | "completed";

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
  match: {
    priorities?: Priority[];
    types?: TicketType[];
    tiers?: AccountTier[];
    /** Match on the current assessment, e.g. { mdr: ["reportable_30_day"] }. */
    assessment?: { complaint?: ComplaintStatus[]; mdr?: MdrDecision[]; ivdr?: IvdrDecision[] };
  };
  metrics: MetricDef[];
}

/** A regulatory or standards reference shown in field popups. Summaries are paraphrased, never quoted. */
export interface RegulatoryReference {
  id: string;
  /** Issuing body, e.g. "FDA", "CMS", "ISO", "CLSI", "EU". */
  source: string;
  /** Short citation, e.g. "21 CFR 803.50". */
  citation: string;
  title: string;
  /** Plain-language summary in our own words. */
  summary: string;
  /** Why it matters for this field / what to do. */
  practice?: string;
  url: string;
}

export interface ReferenceSettings {
  references: RegulatoryReference[];
  /** Field key (e.g. "ticket.awareAt") → reference ids shown in that field's popup. */
  fields: Record<string, string[]>;
}

export interface SlaSettings {
  calendar: BusinessCalendar;
  /** Order matters: for each metric key the first matching policy wins. */
  policies: SlaPolicy[];
  /** Field service clocks for work orders (match on priority and tier). Same rules as ticket policies. */
  workOrderPolicies?: SlaPolicy[];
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
