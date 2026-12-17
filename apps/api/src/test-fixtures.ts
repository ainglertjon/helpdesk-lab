// Fixtures shared by unit tests and the eval harness. No database, no network.
import type { AssistTicket } from "./assist.js";
import type { Directory } from "./call-assist.js";
import type { CreateMessage, Message, MessageParams } from "./model.js";

export const AST_DOWN_TICKET: AssistTicket = {
  number: 1, subject: "AST analyzer down: incubation carousel error after power outage", type: "incident", priority: "urgent", state: "open",
  requester: "ana.ortiz@example.org",
  account: { name: "Riverbend Regional Medical Center", tier: "enterprise" },
  contact: { name: "Ana Ortiz", email: "ana.ortiz@example.org", role: "micro_supervisor" },
  asset: { model: "AST-Prime 2", serialNumber: "ASTP2-004417", productLine: "id_ast", status: "down" },
  assessment: { complaint: "not_assessed", patientImpact: "unknown" },
  events: [
    { type: "created", body: null, actor: "seed", at: "2026-12-16T08:00:00.000Z" },
    { type: "reply_sent", body: "We're looking at it now. Can you send the error code from the event log?", actor: "agent@example.com", at: "2026-12-16T08:30:00.000Z" },
  ],
};

export const DIRECTORY: Directory = {
  accounts: [
    { id: "acc-riverbend", name: "Riverbend Regional Medical Center" },
    { id: "acc-northgate", name: "Northgate Reference Laboratories" },
    { id: "acc-cedar", name: "Cedar County Public Health Laboratory" },
  ],
  contacts: [
    { id: "c-ana", name: "Ana Ortiz", email: "ana.ortiz@example.org", accountId: "acc-riverbend" },
    { id: "c-ben", name: "Ben Hale", email: "ben.hale@example.org", accountId: "acc-riverbend" },
    { id: "c-lee", name: "Lee Moreno", email: "lee.moreno@example.net", accountId: "acc-northgate" },
    { id: "c-kim", name: "Kim Park", email: "kim.park@example.net", accountId: "acc-northgate" },
    { id: "c-sam", name: "Sam Whitley", email: "sam.whitley@example.com", accountId: "acc-cedar" },
  ],
  assets: [
    { id: "a-rb-ast", model: "AST-Prime 2", serialNumber: "ASTP2-004417", productLine: "id_ast", accountId: "acc-riverbend" },
    { id: "a-rb-bc", model: "BC-480", serialNumber: "BC480-100231", productLine: "blood_culture", accountId: "acc-riverbend" },
    { id: "a-ng-ast", model: "AST-Prime 2", serialNumber: "ASTP2-005102", productLine: "id_ast", accountId: "acc-northgate" },
    { id: "a-cc-bc", model: "BC-240", serialNumber: "BC240-007716", productLine: "blood_culture", accountId: "acc-cedar" },
  ],
};

type Block = Record<string, unknown>;

export function fakeMessage(content: Block[], stop_reason: string, model = "claude-opus-5-5"): Message {
  return {
    id: `msg_${Math.random().toString(36).slice(2)}`, type: "message", role: "assistant", model, content, stop_reason, stop_sequence: null,
    usage: { input_tokens: 100, output_tokens: 50, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
  } as unknown as Message;
}

let nextId = 0;
export const toolUse = (name: string, input: Record<string, unknown>): Block => ({ type: "tool_use", id: `toolu_${++nextId}`, name, input });
export const text = (t: string): Block => ({ type: "text", text: t });

/** A fake model that returns the scripted turns in order and records every request it got. */
export function scripted(turns: Message[]): CreateMessage & { calls: MessageParams[] } {
  const calls: MessageParams[] = [];
  const fn = (async (p: MessageParams) => {
    calls.push(JSON.parse(JSON.stringify(p))); // snapshot what would go over the wire
    const next = turns.shift();
    if (!next) throw new Error("scripted model ran out of turns");
    return next;
  }) as CreateMessage & { calls: MessageParams[] };
  fn.calls = calls;
  return fn;
}
