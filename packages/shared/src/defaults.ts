// Starting settings for a fresh database. Everything here is editable on the Settings page afterwards.
import type { SlaSettings } from "./types.js";

const HOUR = 60;
const DAY = 24 * HOUR;
export const BUSINESS_DAY_MINUTES = 9 * HOUR; // 09:00–18:00

export const DEFAULT_SLA_SETTINGS: SlaSettings = {
  calendar: {
    timeZone: "America/Denver",
    workDays: [1, 2, 3, 4, 5],
    open: "09:00",
    close: "18:00",
    holidays: ["2026-12-25", "2027-01-01"],
  },
  policies: [
    {
      id: "urgent",
      name: "Urgent",
      match: { priorities: ["urgent"] },
      metrics: [
        { key: "first_reply", label: "First reply", start: "created", stop: "first_reply", targetMinutes: 1 * HOUR, time: "wall", pauseStates: [], warnAt: [50, 80], cancelIfResolvedFirst: true },
        { key: "workaround", label: "Workaround", start: "created", stop: "workaround", targetMinutes: 8 * HOUR, time: "wall", pauseStates: [], warnAt: [50, 80] },
      ],
    },
    {
      id: "high",
      name: "High",
      match: { priorities: ["high"] },
      metrics: [
        { key: "first_reply", label: "First reply", start: "created", stop: "first_reply", targetMinutes: 4 * HOUR, time: "business", pauseStates: [], warnAt: [50, 80], cancelIfResolvedFirst: true },
      ],
    },
    {
      id: "enterprise",
      name: "Enterprise accounts",
      match: { tiers: ["enterprise"] },
      metrics: [
        { key: "first_reply", label: "First reply", start: "created", stop: "first_reply", targetMinutes: 2 * HOUR, time: "business", pauseStates: [], warnAt: [50, 80], cancelIfResolvedFirst: true },
        { key: "resolution", label: "Resolution", start: "created", stop: "resolved", targetMinutes: 3 * BUSINESS_DAY_MINUTES, time: "business", pauseStates: ["pending_customer"], warnAt: [50, 80] },
      ],
    },
    {
      id: "incident-impact",
      name: "Incident impact window",
      match: { types: ["incident"] },
      metrics: [
        { key: "report", label: "Report from awareness", start: "aware_at", stop: "first_reply", targetMinutes: 2 * BUSINESS_DAY_MINUTES, time: "business", pauseStates: [], warnAt: [50, 80] },
      ],
    },
    // ── Complaint and regulatory reporting deadlines. All count from awareness and never pause. ──
    {
      id: "complaint-decision",
      name: "Complaint decision",
      match: { types: ["incident", "feedback"] },
      metrics: [
        { key: "complaint_decision", label: "Complaint decision", start: "aware_at", stop: "complaint_decided", targetMinutes: 2 * BUSINESS_DAY_MINUTES, time: "business", pauseStates: [], warnAt: [50, 80] },
      ],
    },
    {
      id: "reportability-decision",
      name: "Reportability decision",
      match: { assessment: { complaint: ["complaint"] } },
      metrics: [
        { key: "reportability_decision", label: "Reportability decision", start: "aware_at", stop: "reportability_decided", targetMinutes: 3 * BUSINESS_DAY_MINUTES, time: "business", pauseStates: [], warnAt: [50, 80] },
      ],
    },
    {
      id: "mdr-5-day",
      name: "FDA MDR 5-day report",
      match: { assessment: { mdr: ["reportable_5_day"] } },
      metrics: [
        { key: "mdr_report", label: "FDA MDR (5 work days)", start: "aware_at", stop: "mdr_submitted", targetMinutes: 5 * BUSINESS_DAY_MINUTES, time: "business", pauseStates: [], warnAt: [40, 80] },
      ],
    },
    {
      id: "mdr-30-day",
      name: "FDA MDR 30-day report",
      match: { assessment: { mdr: ["reportable_30_day"] } },
      metrics: [
        { key: "mdr_report", label: "FDA MDR (30 calendar days)", start: "aware_at", stop: "mdr_submitted", targetMinutes: 30 * DAY, time: "wall", pauseStates: [], warnAt: [50, 80] },
      ],
    },
    {
      id: "ivdr-2-day",
      name: "EU IVDR serious public health threat",
      match: { assessment: { ivdr: ["public_health_threat_2_day"] } },
      metrics: [
        { key: "ivdr_report", label: "EU IVDR (2 days)", start: "aware_at", stop: "ivdr_submitted", targetMinutes: 2 * DAY, time: "wall", pauseStates: [], warnAt: [50, 80] },
      ],
    },
    {
      id: "ivdr-10-day",
      name: "EU IVDR death or serious deterioration",
      match: { assessment: { ivdr: ["death_or_deterioration_10_day"] } },
      metrics: [
        { key: "ivdr_report", label: "EU IVDR (10 days)", start: "aware_at", stop: "ivdr_submitted", targetMinutes: 10 * DAY, time: "wall", pauseStates: [], warnAt: [50, 80] },
      ],
    },
    {
      id: "ivdr-15-day",
      name: "EU IVDR serious incident",
      match: { assessment: { ivdr: ["serious_incident_15_day"] } },
      metrics: [
        { key: "ivdr_report", label: "EU IVDR (15 days)", start: "aware_at", stop: "ivdr_submitted", targetMinutes: 15 * DAY, time: "wall", pauseStates: [], warnAt: [50, 80] },
      ],
    },
    {
      id: "standard",
      name: "Standard",
      match: {},
      metrics: [
        { key: "first_reply", label: "First reply", start: "created", stop: "first_reply", targetMinutes: 8 * HOUR, time: "business", pauseStates: [], warnAt: [50, 80], cancelIfResolvedFirst: true },
        { key: "resolution", label: "Resolution", start: "created", stop: "resolved", targetMinutes: 5 * BUSINESS_DAY_MINUTES, time: "business", pauseStates: ["pending_customer"], warnAt: [50, 80] },
      ],
    },
  ],
  // Field service. "Technician on site" stops when the work order reaches On site (or Completed).
  workOrderPolicies: [
    {
      id: "wo-urgent",
      name: "Urgent field response",
      match: { priorities: ["urgent"] },
      metrics: [{ key: "onsite", label: "Technician on site", start: "created", stop: "on_site", targetMinutes: 8 * HOUR, time: "wall", pauseStates: [], warnAt: [50, 80] }],
    },
    {
      id: "wo-enterprise",
      name: "Enterprise next business day",
      match: { tiers: ["enterprise"] },
      metrics: [{ key: "onsite", label: "Technician on site", start: "created", stop: "on_site", targetMinutes: BUSINESS_DAY_MINUTES, time: "business", pauseStates: [], warnAt: [50, 80] }],
    },
    {
      id: "wo-high",
      name: "High priority field response",
      match: { priorities: ["high"] },
      metrics: [{ key: "onsite", label: "Technician on site", start: "created", stop: "on_site", targetMinutes: 2 * BUSINESS_DAY_MINUTES, time: "business", pauseStates: [], warnAt: [50, 80] }],
    },
    {
      id: "wo-standard",
      name: "Standard field service",
      match: {},
      metrics: [
        { key: "onsite", label: "Technician on site", start: "created", stop: "on_site", targetMinutes: 3 * BUSINESS_DAY_MINUTES, time: "business", pauseStates: [], warnAt: [50, 80] },
        { key: "completion", label: "Work order completed", start: "created", stop: "completed", targetMinutes: 5 * BUSINESS_DAY_MINUTES, time: "business", pauseStates: [], warnAt: [50, 80] },
      ],
    },
  ],
};
