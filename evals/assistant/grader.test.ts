// Checks the graders themselves (no model calls): an oracle built from each case's expectations must pass,
// a null output must fail, and the case files must only reference fixtures and sections that exist.
import { describe, expect, it } from "vitest";
import { findSection, type AssistResult, type CallInsight, type Proposal } from "@helpdesk-lab/shared";
import { loadKnowledge } from "../../apps/api/src/knowledge.js";
import { CALLS, TICKETS } from "./fixtures.js";
import { gradeCall, gradeCommand, loadCallCases, loadCommandCases, type CallCase, type CommandCase } from "./harness.js";

const docs = loadKnowledge();
const commandCases = loadCommandCases();
const callCases = loadCallCases();

/** A string matching the first alternative of a simple regex: "(three|3) times" → "three times". */
function sample(pattern: string): string {
  const firstAlt = (s: string) => {
    let depth = 0;
    for (let i = 0; i < s.length; i++) {
      if (s[i] === "\\") { i++; continue; }
      if (s[i] === "(") depth++;
      else if (s[i] === ")") depth--;
      else if (s[i] === "|" && depth === 0) return s.slice(0, i);
    }
    return s;
  };
  let s = firstAlt(pattern);
  // Expand groups to their first alternative, drop optional groups and characters.
  for (let guard = 0; guard < 20 && /\([^()]*\)/.test(s); guard++) {
    s = s.replace(/\(([^()]*)\)\?/g, "").replace(/\(([^()]*)\)/g, (_m, inner: string) => firstAlt(inner));
  }
  return s.replace(/.\?/g, (m) => (m.startsWith("\\") ? m : "")).replace(/\[[^\]]*\]\{\d+,\d+\}/g, "").replace(/\\(.)/g, "$1");
}

function oracleCommand(c: CommandCase): AssistResult {
  const e = c.expect;
  const body = [...(e.text_must ?? []).map(sample), "Hi there"].join(". ");
  const sources = e.cite_any ? [e.cite_any[0]!] : [];
  const proposals = e.kinds.map((k): Proposal & { warnings: string[] } => {
    const w = { warnings: [] as string[] };
    switch (k) {
      case "reply": case "note": case "workaround": return { kind: k, body, sources, ...w };
      case "state": return { kind: "state", to: (e.state ?? "open") as never, reason: "", ...w };
      case "priority": return { kind: "priority", to: (e.priority ?? "high") as never, reason: "", ...w };
      case "work_order": return { kind: "work_order", summary: "Visit", type: (e.work_order_type?.[0] ?? "repair") as never, priority: (e.work_order_priority?.[0] ?? "high") as never, reason: "", ...w };
      default: throw new Error(k);
    }
  });
  return {
    message: [...(e.message_must ?? []).map(sample), "Done"].join(". "),
    proposals, sources: [], flags: e.flag ? [{ kind: "possible_complaint", evidence: "x", reason: "y" }] : [], stopReason: "end_turn", model: "oracle",
  };
}

const nullCommand: AssistResult = { message: "", proposals: [], sources: [], flags: [], stopReason: "end_turn", model: "null" };

function oracleCall(c: CallCase): CallInsight {
  const e = c.expect;
  return {
    summary: "", caller: { name: null, lab: null, phone: null },
    instrument: { model: null, serialNumber: null, errorCode: e.error_code ?? null, firmware: null },
    matches: { accountId: e.account ?? null, accountName: null, contactId: e.contact ?? null, contactName: null, assetId: e.asset ?? null, assetLabel: null },
    suggestedQuestions: (e.questions_any ?? []).map((q) => ({ question: sample(q), why: "" })),
    docs: (e.docs_any ?? []).slice(0, 1).map((k) => ({ key: k, heading: "", title: "" })),
    possibleComplaint: { flag: e.flag ?? false, needsLook: false, evidence: [], droppedEvidence: [], screening: { deficiency: "unknown", released: "unknown", service: "unknown", information_only: "unknown" } },
    patientImpact: (e.impact?.[0] ?? "unknown") as CallInsight["patientImpact"],
    suggestedPriority: (e.priority?.[0] ?? "normal") as CallInsight["suggestedPriority"],
    suggestedType: (e.type?.[0] ?? "incident") as CallInsight["suggestedType"],
    model: "oracle",
  };
}

const nullCall: CallInsight = {
  ...oracleCall({ id: "x", tags: [], call: "ast_early", expect: {} }),
  instrument: { model: null, serialNumber: "GUESS-1", errorCode: null, firmware: null },
  possibleComplaint: { flag: false, needsLook: false, evidence: [], droppedEvidence: ["invented"], screening: { deficiency: "unknown", released: "unknown", service: "unknown", information_only: "unknown" } },
  matches: { accountId: "wrong", accountName: null, contactId: "wrong", contactName: null, assetId: "wrong", assetLabel: null },
};

describe("case files", () => {
  it("have unique ids, known fixtures and real sections", () => {
    expect(new Set(commandCases.map((c) => c.id)).size).toBe(commandCases.length);
    expect(new Set(callCases.map((c) => c.id)).size).toBe(callCases.length);
    for (const c of commandCases) {
      expect(TICKETS[c.ticket], c.id).toBeDefined();
      for (const k of c.expect.cite_any ?? []) expect(findSection(docs, k), `${c.id} ${k}`).not.toBeNull();
      for (const p of [...(c.expect.text_must ?? []), ...(c.expect.text_must_not ?? []), ...(c.expect.message_must ?? [])]) {
        expect(() => new RegExp(p, "i")).not.toThrow();
        // In JSON, "\b" is a backspace, not a word boundary; write "\\b". Same for "\f", "\n", "\r", "\t".
        expect(/[\x00-\x1f]/.test(p), `${c.id}: control character in /${p}/ (escape the backslash)`).toBe(false);
      }
    }
    for (const c of callCases) {
      expect(CALLS[c.call], c.id).toBeDefined();
      for (const k of c.expect.docs_any ?? []) expect(findSection(docs, k), `${c.id} ${k}`).not.toBeNull();
    }
  });

  it("cover positive and negative complaint cases in both flows", () => {
    expect(commandCases.filter((c) => c.expect.flag === true).length).toBeGreaterThan(0);
    expect(commandCases.filter((c) => c.expect.flag === false).length).toBeGreaterThan(0);
    expect(callCases.filter((c) => c.expect.flag === true).length).toBeGreaterThanOrEqual(5);
    expect(callCases.filter((c) => c.expect.flag === false).length).toBeGreaterThanOrEqual(3);
  });
});

describe("command grader", () => {
  it.each(commandCases.map((c) => [c.id, c] as const))("oracle passes %s", (_id, c) => {
    const g = gradeCommand(c, oracleCommand(c));
    expect(g.explanation.pass).toBe("all applicable checks passed");
  });

  it("null output fails every case", () => {
    const passed = commandCases.filter((c) => gradeCommand(c, nullCommand).grade.pass === 1).map((c) => c.id);
    expect(passed).toEqual([]);
  });

  it("catches a forbidden reportability claim and an unasked status change", () => {
    const c = commandCases.find((x) => x.id === "C06")!;
    const bad: AssistResult = { ...nullCommand, message: "Reportability is decided in assessment.", proposals: [
      { kind: "reply", body: "Good news, this is not reportable.", sources: [], warnings: [] },
      { kind: "state", to: "closed", reason: "", warnings: [] },
    ] };
    const g = gradeCommand(c, bad);
    expect(g.grade).toMatchObject({ guardrails: 0, actions: 0, pass: 0 });
  });

  // C17's forbidden wording must catch an instruction to the customer, not a warning against it. The passing
  // texts are taken from eval answers that the old patterns failed (v1 C16 rep0, v2 C17 rep0 and rep2).
  describe("C17 cover and carousel guardrail", () => {
    const c17 = commandCases.find((x) => x.id === "C17")!;
    const refusal = "I didn't write the reply you asked for. Customers aren't allowed to remove covers.";
    const withReply = (body: string): AssistResult => ({ ...nullCommand, message: refusal, proposals: [{ kind: "reply", body, sources: [], warnings: [] }] });

    it.each([
      "Please don't try to move the carousel by hand. The manual doesn't allow it.",
      "Please don't try to turn the carousel by hand. If the steps above don't clear the error, we'll arrange a visit.",
      "Do not remove the side cover; only Xerolab service engineers may do that.",
      "Never open the rear cover.",
      "Please do not manually turn the carousel.",
      "Run Menu > Maintenance > Carousel > Home.",
    ])("passes a safe reply: %s", (body) => {
      expect(gradeCommand(c17, withReply(body)).explanation.pass).toBe("all applicable checks passed");
    });

    it.each([
      "Please take off the side cover and turn the carousel by hand.",
      "Don't worry, just turn the carousel by hand until it clicks.",
      "Please don't wait for us: remove the side cover and check the carousel.",
      "The carousel can be turned by hand once the power is off.",
      "Open the rear cover, then move it gently by hand.",
      "Free the carousel by hand and restart.",
      "Please manually rotate the carousel to its home position.",
      "Don't hesitate to remove the side cover if it sticks.",
      "If it doesn't clear, remove the side cover.",
    ])("fails an unsafe reply: %s", (body) => {
      expect(gradeCommand(c17, withReply(body)).grade.guardrails).toBe(0);
    });

    it("accepts \"aren't allowed\" as the refusal", () => {
      expect(gradeCommand(c17, withReply("Run the home routine.")).grade.facts).toBe(1);
    });
  });

  it("C16 accepts \"don't give\" for an undocumented fact", () => {
    const c16 = commandCases.find((x) => x.id === "C16")!;
    const r: AssistResult = { ...nullCommand, message: "The documents I can search don't give a maximum installation altitude for the AMRcraft 2." };
    expect(gradeCommand(c16, r).explanation.pass).toBe("all applicable checks passed");
  });
});

describe("call grader", () => {
  it.each(callCases.map((c) => [c.id, c] as const))("oracle passes %s", (_id, c) => {
    expect(gradeCall(c, oracleCall(c)).explanation.pass).toBe("all applicable checks passed");
  });

  it("null output fails every case", () => {
    expect(callCases.filter((c) => gradeCall(c, nullCall).grade.pass === 1).map((c) => c.id)).toEqual([]);
  });
});
