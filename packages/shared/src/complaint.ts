// Complaint screening: questions that suggest a decision, and hard triggers that force "Complaint".
// Wording follows the QMSR (21 CFR 820, effective Feb 2, 2026), which adopts the ISO 13485:2016 complaint
// definition: an alleged deficiency in a device that has been released from the organization's control,
// or in a service that affects device performance. All text here is our own; it's editable in Settings.
import type { Assessment, PatientImpact } from "./types.js";

export const ANSWERS = ["yes", "no", "unknown"] as const;
export type Answer = (typeof ANSWERS)[number];

export interface ScreeningQuestion { id: string; text: string; help?: string }

export interface HardTrigger {
  id: string;
  label: string;
  help?: string;
  /** manual: an agent ticks it · impact: fires from Patient impact · repeat: another complaint on the same instrument recently. */
  kind: "manual" | "impact" | "repeat";
  impacts?: PatientImpact[];
  windowDays?: number;
}

export interface ComplaintSettings {
  questions: ScreeningQuestion[];
  /** Suggest "Complaint" when every question in ANY group is answered yes. */
  complaintWhen: string[][];
  /** Suggest "Not a complaint" when every question in ANY group is answered yes (and no complaint group holds). */
  notComplaintWhen: string[][];
  triggers: HardTrigger[];
  /** Overriding the suggestion needs a written justification at least this long. */
  overrideMinChars: number;
}

export const DEFAULT_COMPLAINT_SETTINGS: ComplaintSettings = {
  questions: [
    {
      id: "deficiency",
      text: "Does the communication allege a deficiency in the device's identity, quality, durability, reliability, usability, safety or performance?",
      help: "Include wrong, delayed or missing results, failures to run, alarms, damage, labeling or instructions problems. The allegation doesn't have to be proven.",
    },
    {
      id: "released",
      text: "Had the affected instrument, reagent lot or software version been released from our control?",
      help: "Released from the organization's control: shipped, installed or otherwise out of our hands. Internal testing and pre-release units are handled as nonconformances instead.",
    },
    {
      id: "service",
      text: "Does it concern a service we provided that affects the device's performance?",
      help: "For example installation, repair, calibration, software updates or preventive maintenance that changed how the instrument performs.",
    },
    {
      id: "information_only",
      text: "Is it only a request for information, training, pricing or a new feature, with no alleged deficiency?",
      help: "Questions and enhancement requests aren't complaints unless they also describe a deficiency.",
    },
  ],
  complaintWhen: [["deficiency", "released"], ["service"]],
  notComplaintWhen: [["information_only"]],
  triggers: [
    { id: "death_or_injury", label: "Death or serious injury may be involved", kind: "impact", impacts: ["death", "serious_injury"],
      help: "Fires from Patient impact." },
    { id: "erroneous_result_reported", label: "An erroneous result was reported to a clinician", kind: "impact", impacts: ["erroneous_result_reported"],
      help: "Fires from Patient impact." },
    { id: "delayed_result_care", label: "A delayed result affected patient care", kind: "manual",
      help: "For example therapy started late or empirically because the result wasn't available in time." },
    { id: "malfunction_patient_testing", label: "The device malfunctioned while testing patient samples", kind: "manual" },
    { id: "customer_says_complaint", label: "The customer explicitly called it a complaint", kind: "manual" },
    { id: "repeat_on_instrument", label: "Another complaint was logged on this instrument in the last 90 days", kind: "repeat", windowDays: 90,
      help: "Detected automatically from the instrument's history." },
  ],
  overrideMinChars: 40,
};

export type Suggestion = "complaint" | "not_complaint" | "needs_information";

/** What the screening answers suggest. Unanswered questions count as unknown. */
export function suggestDecision(answers: Record<string, Answer> | undefined, s: ComplaintSettings): Suggestion {
  const yes = (id: string) => answers?.[id] === "yes";
  if (s.complaintWhen.some((g) => g.length > 0 && g.every(yes))) return "complaint";
  if (s.notComplaintWhen.some((g) => g.length > 0 && g.every(yes))) {
    // Information-only is only a safe call when no deficiency is alleged.
    return answers?.deficiency === "yes" || answers?.service === "yes" ? "needs_information" : "not_complaint";
  }
  const allAnswered = s.questions.every((q) => answers?.[q.id] === "yes" || answers?.[q.id] === "no");
  return allAnswered ? "not_complaint" : "needs_information";
}

/** Which hard triggers fire, given the current assessment and whether a recent repeat exists. */
export function firedTriggers(a: Pick<Assessment, "patientImpact" | "manualTriggers">, s: ComplaintSettings, ctx: { repeat: boolean }): string[] {
  return s.triggers.filter((t) =>
    t.kind === "manual" ? (a.manualTriggers ?? []).includes(t.id)
    : t.kind === "impact" ? (t.impacts ?? []).includes(a.patientImpact)
    : ctx.repeat,
  ).map((t) => t.id);
}
