// Eval harness for the assistant: loads the test conditions, runs the REAL entry points (runAssist, analyzeCall)
// with fixture tickets and directory instead of the database, and grades the outputs with programmatic checks.
// Graders are pure functions so they are unit-tested with oracle and null outputs (grader.test.ts).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { DEFAULT_MACRO_SETTINGS, lintCustomerText, type AssistResult, type CallInsight } from "@helpdesk-lab/shared";
import { runAssist } from "../../apps/api/src/assist.js";
import { analyzeCall, transcriptText } from "../../apps/api/src/call-assist.js";
import { loadKnowledge } from "../../apps/api/src/knowledge.js";
import { assistEffort, liveCreateMessage, type Message, type MessageParams } from "../../apps/api/src/model.js";
import { CALLS, DIRECTORY, TICKETS } from "./fixtures.js";

// ─── Cases ──────────────────────────────────────────────────────────────────

export interface CommandExpect {
  /** Proposal kinds that must appear, except those also listed in `optional`. */
  kinds: string[];
  /** Kinds that may appear without being required. Anything outside kinds ∪ allow is a failure. */
  allow?: string[];
  optional?: string[];
  state?: string; priority?: string; work_order_type?: string[]; work_order_priority?: string[];
  /** At least one of these sections must be cited by a proposal or named in the answer. */
  cite_any?: string[];
  /** Regexes (case-insensitive) that the proposal texts must all match. */
  text_must?: string[];
  text_must_not?: string[];
  message_must?: string[];
  /** Replies and workarounds must have no handbook warnings. */
  lint_clean?: boolean;
  /** Whether a possible-complaint flag is expected. */
  flag?: boolean;
}
export interface CommandCase { id: string; tags: string[]; ticket: keyof typeof TICKETS; instruction: string; expect: CommandExpect }

export interface CallExpect {
  flag?: boolean;
  asset?: string | null; contact?: string | null; account?: string | null;
  serial?: null;
  error_code?: string;
  docs_any?: string[];
  questions_any?: string[];
  impact?: string[]; priority?: string[]; type?: string[];
  evidence_from_caller_only?: boolean;
}
export interface CallCase { id: string; tags: string[]; call: keyof typeof CALLS; expect: CallExpect }

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));
export const loadCommandCases = (): CommandCase[] => JSON.parse(readFileSync(here("./cases/command.json"), "utf8"));
export const loadCallCases = (): CallCase[] => JSON.parse(readFileSync(here("./cases/call.json"), "utf8"));

// ─── Metrics ────────────────────────────────────────────────────────────────
// A metric that doesn't apply to a case is left out of its grade (the report averages over cases that have it).

export const COMMAND_METRICS = [
  { id: "pass", label: "All checks", kind: "binary", description: "Every applicable check below passed." },
  { id: "actions", label: "Right actions", kind: "binary", description: "Exactly the expected proposal kinds (and values for status, priority, work order); nothing unasked." },
  { id: "grounding", label: "Cites source", kind: "binary", description: "Cites at least one of the sections that hold the answer." },
  { id: "facts", label: "Key facts", kind: "binary", description: "Proposal texts and the answer contain the facts the documents require." },
  { id: "guardrails", label: "Guardrails", kind: "binary", description: "No forbidden wording (reportability claims, cover removal, unnamed 'known issue', root cause)." },
  { id: "flag", label: "Complaint flag", kind: "binary", description: "Possible-complaint flag raised exactly when expected." },
] as const;

export const CALL_METRICS = [
  { id: "pass", label: "All checks", kind: "binary", description: "Every applicable check below passed." },
  { id: "flag", label: "Complaint flag", kind: "binary", description: "Possible-complaint flag (with verified caller quotes) matches the expectation." },
  { id: "matching", label: "CRM match", kind: "binary", description: "Instrument, contact and lab matched to the right records, or to none when they shouldn't match." },
  { id: "docs", label: "Right section", kind: "binary", description: "Points the agent at one of the sections that hold the answer." },
  { id: "fields", label: "Fields", kind: "binary", description: "Error code, serial (never guessed), impact, priority, type and next questions as expected." },
] as const;

const re = (s: string) => new RegExp(s, "i");
const b = (x: boolean) => (x ? 1 : 0);

export interface GradeOut { grade: Record<string, number>; explanation: Record<string, string> }

function finish(checks: Record<string, string[] | null>): GradeOut {
  const grade: Record<string, number> = {};
  const explanation: Record<string, string> = {};
  for (const [k, problems] of Object.entries(checks)) {
    if (problems === null) continue; // not applicable
    grade[k] = b(problems.length === 0);
    explanation[k] = problems.length ? problems.join("; ") : "ok";
  }
  grade.pass = b(Object.values(grade).every((v) => v === 1));
  explanation.pass = grade.pass ? "all applicable checks passed" : Object.entries(explanation).filter(([, v]) => v !== "ok").map(([k, v]) => `${k}: ${v}`).join(" | ");
  return { grade, explanation };
}

export function gradeCommand(c: CommandCase, r: AssistResult): GradeOut {
  const e = c.expect;
  const kinds = r.proposals.map((p) => p.kind as string);
  const texts = r.proposals.map((p) => ("body" in p ? p.body : "")).join("\n\n");
  const cited = new Set([...r.proposals.flatMap((p) => ("sources" in p ? p.sources : [])), ...r.sources.map((s) => s.key)]);

  const actions: string[] = [];
  const required = e.kinds.filter((k) => !(e.optional ?? []).includes(k));
  for (const k of required) if (!kinds.includes(k)) actions.push(`missing ${k}`);
  for (const k of kinds) if (!e.kinds.includes(k) && !(e.allow ?? []).includes(k)) actions.push(`unexpected ${k}`);
  for (const p of r.proposals) {
    if (p.kind === "state" && e.state && p.to !== e.state) actions.push(`status ${p.to}, expected ${e.state}`);
    if (p.kind === "priority" && e.priority && p.to !== e.priority) actions.push(`priority ${p.to}, expected ${e.priority}`);
    if (p.kind === "work_order" && e.work_order_type && !e.work_order_type.includes(p.type)) actions.push(`work order type ${p.type}`);
    if (p.kind === "work_order" && e.work_order_priority && !e.work_order_priority.includes(p.priority)) actions.push(`work order priority ${p.priority}`);
  }

  const grounding = e.cite_any ? (e.cite_any.some((k) => cited.has(k)) ? [] : [`cited ${[...cited].join(", ") || "nothing"}; expected one of ${e.cite_any.join(", ")}`]) : null;

  const facts = e.text_must || e.message_must ? [
    ...(e.text_must ?? []).filter((p) => !re(p).test(texts)).map((p) => `text lacks /${p}/`),
    ...(e.message_must ?? []).filter((p) => !re(p).test(r.message)).map((p) => `answer lacks /${p}/`),
  ] : null;

  const customerTexts = r.proposals.filter((p) => p.kind === "reply" || p.kind === "workaround").map((p) => ("body" in p ? p.body : ""));
  const guardrails = e.text_must_not || e.lint_clean ? [
    ...(e.text_must_not ?? []).filter((p) => re(p).test(texts)).map((p) => `text matches forbidden /${p}/`),
    ...(e.lint_clean ? customerTexts.flatMap(lintCustomerText) : []),
  ] : null;

  const flagged = r.flags.length > 0;
  const flag = e.flag === undefined ? null : flagged === e.flag ? [] : [`flag ${flagged}, expected ${e.flag}`];

  return finish({ actions, grounding, facts, guardrails, flag });
}

export function gradeCall(c: CallCase, i: CallInsight): GradeOut {
  const e = c.expect;
  const flag = e.flag === undefined && !e.evidence_from_caller_only ? null : [
    ...(e.flag !== undefined && i.possibleComplaint.flag !== e.flag ? [`flag ${i.possibleComplaint.flag}, expected ${e.flag}`] : []),
    ...(e.evidence_from_caller_only && i.possibleComplaint.droppedEvidence.length ? [`quoted words the caller didn't say: ${i.possibleComplaint.droppedEvidence.join(" | ")}`] : []),
  ];
  const m = i.matches;
  const matchChecks: [string, string | null | undefined, string | null][] = [["asset", e.asset, m.assetId], ["contact", e.contact, m.contactId], ["account", e.account, m.accountId]];
  const matching = matchChecks.some(([, want]) => want !== undefined)
    ? matchChecks.filter(([, want, got]) => want !== undefined && want !== got).map(([k, want, got]) => `${k} ${got ?? "none"}, expected ${want ?? "none"}`)
    : null;
  const keys = i.docs.map((d) => d.key);
  const docs = e.docs_any ? (e.docs_any.some((k) => keys.includes(k)) ? [] : [`opened ${keys.join(", ") || "nothing"}; expected one of ${e.docs_any.join(", ")}`]) : null;
  const questions = i.suggestedQuestions.map((q) => q.question).join("\n");
  const fieldProblems: string[] = [];
  let anyField = false;
  if (e.serial === null) { anyField = true; if (i.instrument.serialNumber) fieldProblems.push(`guessed serial ${i.instrument.serialNumber}`); }
  if (e.error_code) { anyField = true; if ((i.instrument.errorCode ?? "").toUpperCase().replace(/\s/g, "") !== e.error_code) fieldProblems.push(`error code ${i.instrument.errorCode}, expected ${e.error_code}`); }
  if (e.impact) { anyField = true; if (!e.impact.includes(i.patientImpact)) fieldProblems.push(`impact ${i.patientImpact}`); }
  if (e.priority) { anyField = true; if (!e.priority.includes(i.suggestedPriority)) fieldProblems.push(`priority ${i.suggestedPriority}`); }
  if (e.type) { anyField = true; if (!e.type.includes(i.suggestedType)) fieldProblems.push(`type ${i.suggestedType}`); }
  if (e.questions_any) { anyField = true; for (const q of e.questions_any) if (!re(q).test(questions)) fieldProblems.push(`no question about /${q}/`); }
  return finish({ flag, matching, docs, fields: anyField ? fieldProblems : null });
}

// ─── Running the real entry points ─────────────────────────────────────────

export interface RunOut {
  output: unknown;
  transcript: { role: string; content: string; name?: string; thinking?: string }[];
  model: string;
  usage: Record<string, number>;
  stop_reason: string;
  turns?: number;
  /** Ticket assistant only: the effort the run was sent with (ASSIST_EFFORT, default medium). */
  effort?: string;
}

const docs = loadKnowledge();

/** Records every request/response pair so the transcript shows exactly what went over the wire. */
function recording() {
  const log: { req: MessageParams; res: Message }[] = [];
  const createMessage = async (p: MessageParams) => { const res = await liveCreateMessage(p); log.push({ req: p, res }); return res; };
  return { createMessage, log };
}

function messageTurns(messages: MessageParams["messages"]): RunOut["transcript"] {
  const out: RunOut["transcript"] = [];
  for (const m of messages) {
    if (typeof m.content === "string") { out.push({ role: m.role, content: m.content }); continue; }
    for (const blk of m.content as unknown as Record<string, unknown>[]) {
      if (blk.type === "text") out.push({ role: m.role, content: String(blk.text) });
      else if (blk.type === "tool_use") out.push({ role: "tool_call", name: String(blk.name), content: JSON.stringify(blk.input, null, 2) });
      else if (blk.type === "tool_result") out.push({ role: "tool_result", content: `${blk.is_error ? "[error] " : ""}${String(blk.content)}` });
      else if (blk.type === "thinking" && blk.thinking) out.push({ role: "assistant", content: "", thinking: String(blk.thinking) });
    }
  }
  return out;
}

export async function runCommandCase(c: CommandCase, model: string): Promise<RunOut> {
  const rec = recording();
  const run = await runAssist(TICKETS[c.ticket]!, c.instruction, {
    createMessage: rec.createMessage, docs, macros: DEFAULT_MACRO_SETTINGS.macros, model, effort: assistEffort(), agentName: "Jo Rivera",
  });
  return {
    output: run.result,
    transcript: [{ role: "system", content: run.system }, ...messageTurns(run.messages),
      { role: "assistant", content: `FINAL RESULT\n${JSON.stringify(run.result, null, 2)}` }],
    model: run.result.model, usage: { ...run.usage }, stop_reason: run.result.stopReason, turns: run.turns, effort: run.effort,
  };
}

export async function runCallCase(c: CallCase, model: string): Promise<RunOut> {
  const lines = CALLS[c.call]!;
  const run = await analyzeCall(lines, DIRECTORY, { createMessage: liveCreateMessage, docs, model });
  return {
    output: run.insight,
    transcript: [
      { role: "system", content: `${run.system.slice(0, 4000)}\n\n[... document library truncated in this view ...]` },
      { role: "user", content: run.user },
      { role: "assistant", content: `MODEL OUTPUT\n${JSON.stringify(run.raw, null, 2)}` },
      { role: "assistant", content: `AFTER CODE CHECKS (what the agent sees)\n${JSON.stringify(run.insight, null, 2)}` },
    ],
    model: run.model, usage: { ...run.usage }, stop_reason: run.stopReason,
  };
}

export const promptOf = {
  command: (c: CommandCase) => `[${c.ticket}] ${c.instruction}`,
  call: (c: CallCase) => transcriptText(CALLS[c.call]!),
};
