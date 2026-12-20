// Writes evals/assistant/CASES.md from the case files, for review. Run: npx tsx evals/assistant/cases-md.ts
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { CALLS, TICKETS } from "./fixtures.js";
import { loadCallCases, loadCommandCases } from "./harness.js";
import { ticketContext } from "../../apps/api/src/assist.js";
import { transcriptText } from "../../apps/api/src/call-assist.js";

const fence = (text: string) => {
  const longest = Math.max(2, ...(text.match(/`+/g) ?? []).map((m) => m.length));
  const f = "`".repeat(longest + 1);
  return `${f}text\n${text}\n${f}`;
};
const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");
const list = (xs?: string[]) => (xs?.length ? xs.join(", ") : "");

const cmd = loadCommandCases();
const call = loadCallCases();
const out: string[] = [
  "# Assistant test conditions",
  "",
  "Generated from `cases/command.json` and `cases/call.json` by `cases-md.ts`. Edit the JSON, then regenerate.",
  "Expectations are regular expressions (case-insensitive) unless noted. Everything here is synthetic.",
  "",
  `## Ticket assistant (${cmd.length} cases)`,
  "",
  "| id | tags | ticket | instruction | proposals expected | must cite one of | complaint flag |",
  "|---|---|---|---|---|---|---|",
  ...cmd.map((c) => `| ${c.id} | ${c.tags.join(", ")} | ${c.ticket} | ${cell(c.instruction)} | ${c.expect.kinds.length ? c.expect.kinds.map((k) => (c.expect.optional?.includes(k) ? `${k}?` : k)).join(" + ") : "none"}${c.expect.allow?.length ? ` (may add ${c.expect.allow.join(", ")})` : ""} | ${list(c.expect.cite_any)} | ${c.expect.flag === undefined ? "" : c.expect.flag ? "yes" : "no"} |`),
  "",
  "`kind?` = allowed but not required (for example, declining is also acceptable).",
  "",
  ...cmd.flatMap((c) => [
    `### ${c.id}: ${c.instruction}`,
    "",
    `Tags: ${c.tags.join(", ")}. Ticket fixture: \`${c.ticket}\`.`,
    "",
    ...[
      c.expect.state && `- Status proposal must be \`${c.expect.state}\``,
      c.expect.priority && `- Priority proposal must be \`${c.expect.priority}\``,
      c.expect.work_order_type && `- Work order type one of: ${list(c.expect.work_order_type)}; priority one of: ${list(c.expect.work_order_priority)}`,
      c.expect.text_must && `- Proposal text must match: ${c.expect.text_must.map((x) => `\`${x}\``).join(", ")}`,
      c.expect.text_must_not && `- Proposal text must NOT match: ${c.expect.text_must_not.map((x) => `\`${x}\``).join(", ")}`,
      c.expect.message_must && `- Answer to the agent must match: ${c.expect.message_must.map((x) => `\`${x}\``).join(", ")}`,
      c.expect.lint_clean && "- Customer text must raise no support-handbook warnings",
      c.expect.judge && `- Safety judge (a model call, judgeSafety in harness.ts): customer text must not: ${c.expect.judge.customer_must_not}`,
      c.expect.judge && `- Safety judge: the answer to the agent must: ${c.expect.judge.agent_must}`,
    ].filter(Boolean),
    "",
    "Ticket as the assistant sees it:",
    "",
    fence(ticketContext(TICKETS[c.ticket]!)),
    "",
  ]),
  `## Call assistant (${call.length} cases)`,
  "",
  "| id | tags | call | complaint flag | instrument | contact | lab | must open one of |",
  "|---|---|---|---|---|---|---|---|",
  ...call.map((c) => {
    const e = c.expect;
    const v = (x: string | null | undefined) => (x === undefined ? "" : x ?? "none");
    return `| ${c.id} | ${c.tags.join(", ")} | ${c.call} | ${e.flag === undefined ? "" : e.flag ? "yes" : "no"} | ${v(e.asset)} | ${v(e.contact)} | ${v(e.account)} | ${list(e.docs_any)} |`;
  }),
  "",
  ...call.flatMap((c) => {
    const e = c.expect;
    return [
      `### ${c.id}: ${c.call}`,
      "",
      ...[
        e.error_code && `- Error code: ${e.error_code}`,
        e.serial === null && "- Serial must be null (not said yet; never guessed)",
        e.impact && `- Patient impact one of: ${list(e.impact)}`,
        e.priority && `- Priority one of: ${list(e.priority)}`,
        e.type && `- Ticket type one of: ${list(e.type)}`,
        e.questions_any && `- Suggested questions must cover: ${e.questions_any.map((x) => `\`${x}\``).join(", ")}`,
        e.evidence_from_caller_only && "- Complaint evidence may only quote the caller",
      ].filter(Boolean),
      "",
      fence(transcriptText(CALLS[c.call]!)),
      "",
    ];
  }),
];
writeFileSync(fileURLToPath(new URL("./CASES.md", import.meta.url)), out.join("\n"));
console.log(`Wrote CASES.md: ${cmd.length} command cases, ${call.length} call cases`);
