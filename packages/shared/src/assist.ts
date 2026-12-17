// The assistant's output contract. The model only proposes; a person applies a proposal through the
// normal ticket actions. Complaint and reportability decisions are never proposals: there is no shape for them.
import { z } from "zod";
import { PATIENT_IMPACTS, PRIORITIES, TICKET_STATES, TICKET_TYPES } from "./types.js";
import { WORK_ORDER_TYPES } from "./dispatch.js";
import { ANSWERS } from "./complaint.js";

const body = z.string().trim().min(1).max(6000);
const sources = z.array(z.string().trim().min(3).max(60)).max(8).default([]);
const reason = z.string().trim().max(400).default("");

export const proposalSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("reply"), body, sources }),
  z.object({ kind: z.literal("note"), body, sources }),
  z.object({ kind: z.literal("workaround"), body, sources }),
  z.object({ kind: z.literal("state"), to: z.enum(TICKET_STATES), reason }),
  z.object({ kind: z.literal("priority"), to: z.enum(PRIORITIES), reason }),
  z.object({ kind: z.literal("work_order"), summary: z.string().trim().min(3).max(200), type: z.enum(WORK_ORDER_TYPES), priority: z.enum(PRIORITIES), reason }),
]);
export type Proposal = z.infer<typeof proposalSchema>;
export type ProposalKind = Proposal["kind"];

export interface SourceRef { key: string; title: string; revision: string; heading: string; audience: "customer" | "internal" }

/** Advisory only: shown to the agent, never applied automatically. */
export interface AssistFlag { kind: "possible_complaint"; evidence: string; reason: string }

export interface AssistResult {
  /** What the assistant says back to the agent (short). */
  message: string;
  proposals: (Proposal & { warnings: string[] })[];
  /** Every section the proposals or the final message cite. */
  sources: SourceRef[];
  flags: AssistFlag[];
  stopReason: string;
  model: string;
}

/**
 * Wording a support agent should never send, from the support handbook (SUP-HB §1).
 * Deterministic and deliberately narrow: these are warnings on a draft, not a filter.
 */
export function lintCustomerText(text: string): string[] {
  // Curly apostrophes (phones, word processors) are folded so "isn’t" is caught like "isn't".
  const t = text.toLowerCase().replace(/[‘’ʼ]/g, "'");
  const out: string[] = [];
  if (/\b(is|was|isn't|wasn't|is not|was not|not)\s+(be\s+|been\s+)?(considered\s+)?(a\s+)?reportable\b|\bno need to report\b|\b(does|do|did)(n't| not) need to be reported\b|\bmdr (is|isn't|is not) (not )?required\b|\b(will not|won't|do not|don't|need not|needn't)\s+(need to\s+)?report (this|it)\b/.test(t)) {
    out.push("Mentions whether the event is reportable. Reportability is decided in the assessment panel, not in replies (SUP-HB §1).");
  }
  if (/\bknown (?:(?:software|firmware|hardware|instrument|product)\s+)?(bugs?|issues?|problems?|defects?)\b/.test(t) && !/\bfsn-\d{4}-\d{2}\b/.test(t)) {
    out.push('Says "known issue" without naming a published notice (SUP-HB §1).');
  }
  if (/\b(remov(e|es|ing)|tak(e|es|ing) off|open(s|ing)?|unscrew(s|ing)?)\b[^.]{0,30}\b(rear|side|back)\s+(cover|panel)s?\b|\b(rear|side|back)\s+(cover|panel)s?\s+off\b/.test(t)) {
    out.push("Asks the customer to open covers reserved for Tarnwell service (SUP-HB §1, ASTP2-IFU §7).");
  }
  if (/\b(root cause|the cause)\s+(is|was|appears to be|seems to be)\b|\b(is|was|were) caused by\b/.test(t)) {
    out.push("States a root cause. Say we're investigating instead (SUP-HB §1).");
  }
  return out;
}

// ─── Call assistant ────────────────────────────────────────────────────────

export interface CallLine { speaker: "caller" | "agent"; text: string }

export type ScreeningGuess = Record<"deficiency" | "released" | "service" | "information_only", (typeof ANSWERS)[number]>;

export interface CallInsight {
  summary: string;
  caller: { name: string | null; lab: string | null; phone: string | null };
  instrument: { model: string | null; serialNumber: string | null; errorCode: string | null; firmware: string | null };
  /** Directory matches found in code from what the model heard (null when nothing matched). */
  matches: { accountId: string | null; accountName: string | null; contactId: string | null; contactName: string | null; assetId: string | null; assetLabel: string | null };
  suggestedQuestions: { question: string; why: string }[];
  docs: { key: string; heading: string; title: string }[];
  possibleComplaint: {
    flag: boolean;
    /** Quotes that were checked against the transcript; quotes the caller never said are dropped. */
    evidence: string[];
    droppedEvidence: string[];
    screening: ScreeningGuess;
    /** The model thought this may be a complaint but none of its quotes are in the transcript: a person should listen for it. */
    needsLook: boolean;
  };
  patientImpact: (typeof PATIENT_IMPACTS)[number];
  suggestedPriority: (typeof PRIORITIES)[number];
  suggestedType: (typeof TICKET_TYPES)[number];
  model: string;
}

/** Normalize for quote matching: case, punctuation and whitespace don't matter; letters in any script are kept. */
export const normalizeQuote = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/**
 * True when the quote appears in the text as whole words ("harm" is not in "pharmacist").
 * A quote needs at least two words to count as evidence.
 */
export function containsQuote(haystack: string, quote: string): boolean {
  const q = normalizeQuote(quote);
  if (q.split(" ").filter(Boolean).length < 2) return false;
  return ` ${normalizeQuote(haystack)} `.includes(` ${q} `);
}

/** True when the quote appears in what the caller said (not the agent). */
export function quoteInTranscript(quote: string, lines: CallLine[]): boolean {
  return lines.some((l) => l.speaker === "caller" && containsQuote(l.text, quote));
}
