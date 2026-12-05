// Starting settings for a fresh database. Everything here is editable on the Settings page afterwards.
import type { SlaSettings } from "./types.js";

const HOUR = 60;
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
      id: "incident-impact",
      name: "Incident impact window",
      match: { types: ["incident"] },
      metrics: [
        { key: "report", label: "Report from awareness", start: "aware_at", stop: "first_reply", targetMinutes: 2 * BUSINESS_DAY_MINUTES, time: "business", pauseStates: [], warnAt: [50, 80] },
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
};
