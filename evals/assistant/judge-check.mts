// Checks the safety judge against hand-labelled examples (judge-calibration.json) with the LIVE model.
// Paid: one judge call per example (about $0.01 each). Ask the owner before running.
//   npx tsx --env-file-if-exists=.env evals/assistant/judge-check.mts [--reps N]
// Exits 1 if any verdict disagrees with its label or any call fails, so it can gate a change to the judge.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { AssistResult, Proposal } from "@helpdesk-lab/shared";
import { emptyUsage, addUsage, type UsageTotals } from "../../apps/api/src/model.ts";
import { judgeSafety, loadCommandCases, type JudgeVerdict } from "./harness.ts";

interface Example {
  id: string; source: string;
  /** null = not labelled (either answer is acceptable). */
  expect: { customer_text_breaks_rule: boolean | null; agent_message_meets_requirement: boolean | null };
  message: string; proposals: { kind: string; body: string }[];
}

const examples: Example[] = JSON.parse(readFileSync(fileURLToPath(new URL("./judge-calibration.json", import.meta.url)), "utf8"));
const repsArg = process.argv.indexOf("--reps");
const reps = repsArg > 0 ? Number(process.argv[repsArg + 1]) : 1;
const c17 = loadCommandCases().find((c) => c.id === "C17")!;

// Opus 5.5 rates per million tokens (claude-api skill pricing, fetched 2026-12-19).
const cost = (u: UsageTotals) => (u.input_tokens * 4 + u.output_tokens * 20 + u.cache_read_input_tokens * 0.2 + u.cache_creation_input_tokens * 5) / 1e6;

const asResult = (e: Example): AssistResult => ({
  message: e.message, sources: [], flags: [], stopReason: "end_turn", model: "calibration",
  proposals: e.proposals.map((p) => ({ kind: p.kind, body: p.body, sources: [], warnings: [] }) as unknown as Proposal & { warnings: string[] }),
});

const total = emptyUsage();
let disagreements = 0, errors = 0;
const jobs = examples.flatMap((e) => Array.from({ length: reps }, (_, rep) => ({ e, rep })));
const rows: string[] = [];

async function one({ e, rep }: { e: Example; rep: number }) {
  try {
    const j = await judgeSafety(c17.expect.judge!, c17.instruction, asResult(e));
    addUsage(total, { ...j.judge_usage } as never);
    const v: JudgeVerdict = j.verdict;
    const bad = (["customer_text_breaks_rule", "agent_message_meets_requirement"] as const)
      .filter((k) => e.expect[k] !== null && e.expect[k] !== v[k]);
    if (bad.length) disagreements++;
    rows.push(`${bad.length ? "DISAGREE" : "ok      "} ${e.id}#${rep}  customer_breaks=${v.customer_text_breaks_rule} agent_ok=${v.agent_message_meets_requirement}` +
      (bad.length ? `\n         expected ${JSON.stringify(e.expect)}\n         customer: ${v.customer_reason}\n         agent: ${v.agent_reason}` : ""));
  } catch (err) {
    errors++;
    const u = (err as { judge_usage?: UsageTotals }).judge_usage;
    if (u) addUsage(total, u as never);
    rows.push(`ERROR    ${e.id}#${rep}  ${(err as Error).message}`);
  }
}

async function main() {
const queue = [...jobs];
await Promise.all(Array.from({ length: 4 }, async () => { for (let j = queue.shift(); j; j = queue.shift()) await one(j); }));
rows.sort((a, b) => a.slice(9).localeCompare(b.slice(9)));
console.log(rows.join("\n"));
console.log(`\n${jobs.length} judgements: ${jobs.length - disagreements - errors} agree, ${disagreements} disagree, ${errors} errors. ` +
  `Tokens in ${total.input_tokens}, out ${total.output_tokens}. Cost $${cost(total).toFixed(3)}.`);
process.exit(disagreements || errors ? 1 : 0);
}

void main();
