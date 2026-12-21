"use server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { proposalSchema, VOICE_COOKIE, VOICE_COOKIE_MAX_AGE, zonedInstant } from "@helpdesk-lab/shared";
import { apiFetch, ApiError, getSla, type AssistResult, type CallInsight, type CallLine, type Proposal } from "@/lib/api";
import { SESSION_COOKIE, SESSION_MAX_AGE, currentToken, safeNext, sameString, tokenFor } from "@/lib/session";
import { visitorHeader } from "@/lib/visitor";

export interface FormState { message: string; ok?: boolean }

/** Form fields as a plain object; empty strings are kept (the API treats them as absent). */
const fields = (form: FormData, names: string[]) => Object.fromEntries(names.map((n) => [n, String(form.get(n) ?? "").trim()]));

/** Run an API call; on failure return the message for the form, on success redirect. */
async function submit(call: () => Promise<string>): Promise<FormState> {
  let to: string;
  try {
    to = await call();
  } catch (e) {
    return { message: e instanceof ApiError ? e.message : "Couldn't reach the API." };
  }
  revalidatePath("/", "layout");
  redirect(to);
}

export async function loginAction(_prev: { message: string }, form: FormData) {
  const want = await currentToken();
  if (!want) return { message: "Sign-in isn't set up on the server: APP_PASSWORD and SESSION_SECRET must both be set." };
  const given = await tokenFor(String(form.get("password") ?? ""));
  if (!given || !sameString(given, want)) {
    await new Promise((r) => setTimeout(r, 600)); // slow down guessing
    return { message: "Wrong password." };
  }
  (await cookies()).set(SESSION_COOKIE, want, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  redirect(safeNext(form.get("next")));
}

export async function logoutAction() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}

/** Remember the voice switch for this browser. Not a secret, but httpOnly anyway: only the server reads it. */
export async function setVoiceModeAction(on: boolean) {
  (await cookies()).set(VOICE_COOKIE, on === true ? "on" : "off", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: VOICE_COOKIE_MAX_AGE,
  });
}

// ─── Tickets ──────────────────────────────────────────────────────────────────

export async function createTicketAction(_prev: FormState, form: FormData): Promise<FormState> {
  return submit(async () => {
    const f = fields(form, ["subject", "requester", "type", "priority", "awareAt", "accountId", "contactId", "assetId"]);
    const { id } = await apiFetch<{ id: string }>("/tickets", {
      method: "POST",
      body: JSON.stringify({ ...f, awareAt: f.awareAt ? new Date(`${f.awareAt}${String(form.get("tz") ?? "")}`).toISOString() : "" }),
    });
    return `/tickets/${id}`;
  });
}

// Which form fields each ticket action sends.
const ACTION_FIELDS: Record<string, string[]> = {
  reply: ["body"], note: ["body"], workaround: ["body"],
  state: ["to"], priority: ["to"],
  links: ["accountId", "contactId", "assetId"],
  complaint: ["to", "rationale"],
  impact: ["to", "rationale"],
  reportability: ["regime", "to", "rationale"],
  report_submitted: ["regime", "reference", "submittedAt"],
};

export async function ticketAction(id: string, form: FormData) {
  const kind = String(form.get("kind"));
  if (kind === "screening") {
    // Radio groups are named q_<questionId>; manual triggers are checkboxes named "trigger".
    const answers = Object.fromEntries([...form.keys()].filter((k) => k.startsWith("q_")).map((k) => [k.slice(2), String(form.get(k))]));
    const payload = { kind, answers, manualTriggers: form.getAll("trigger").map(String), note: String(form.get("note") ?? "") };
    await apiFetch(`/tickets/${id}/actions`, { method: "POST", body: JSON.stringify(payload) });
    revalidatePath("/", "layout");
    return;
  }
  const payload: Record<string, string> = { kind, ...fields(form, ACTION_FIELDS[kind] ?? []) };
  // datetime-local has no zone; the browser sends local wall time, converted here on the server.
  if (payload.submittedAt) payload.submittedAt = new Date(`${payload.submittedAt}${String(form.get("tz") ?? "")}`).toISOString();
  await apiFetch(`/tickets/${id}/actions`, { method: "POST", body: JSON.stringify(payload) });
  revalidatePath("/", "layout");
}

/** Same as ticketAction but reports errors (used where a bad combination is likely, e.g. links). */
export async function ticketFormAction(id: string, _prev: FormState, form: FormData): Promise<FormState> {
  try {
    await ticketAction(id, form);
    return { ok: true, message: "Saved." };
  } catch (e) {
    return { message: e instanceof ApiError ? e.message : "Couldn't reach the API." };
  }
}

// ─── CRM ──────────────────────────────────────────────────────────────────────

export async function createAccountAction(_prev: FormState, form: FormData): Promise<FormState> {
  return submit(async () => {
    const body = fields(form, ["name", "labType", "tier", "cliaNumber", "phone", "city", "region", "notes"]);
    const { id } = await apiFetch<{ id: string }>("/accounts", { method: "POST", body: JSON.stringify(body) });
    return `/accounts/${id}`;
  });
}

export async function createContactAction(_prev: FormState, form: FormData): Promise<FormState> {
  return submit(async () => {
    const body = fields(form, ["accountId", "name", "email", "phone", "role"]);
    await apiFetch("/contacts", { method: "POST", body: JSON.stringify(body) });
    return `/accounts/${body.accountId}`;
  });
}

export async function createAssetAction(_prev: FormState, form: FormData): Promise<FormState> {
  return submit(async () => {
    const body = fields(form, ["accountId", "productLine", "model", "serialNumber", "udiDi", "location", "installedAt", "warrantyEnd"]);
    const { id } = await apiFetch<{ id: string }>("/assets", { method: "POST", body: JSON.stringify(body) });
    return `/assets/${id}`;
  });
}

export async function assetStatusAction(id: string, form: FormData) {
  await apiFetch(`/assets/${id}/status`, { method: "POST", body: JSON.stringify({ status: form.get("status") }) });
  revalidatePath("/", "layout");
}

// ─── Dispatch ─────────────────────────────────────────────────────────────────

export async function createWorkOrderAction(_prev: FormState, form: FormData): Promise<FormState> {
  return submit(async () => {
    const body = fields(form, ["summary", "type", "priority", "ticketId", "accountId", "assetId"]);
    const { id } = await apiFetch<{ id: string }>("/work-orders", { method: "POST", body: JSON.stringify(body) });
    return `/work-orders/${id}`;
  });
}

/** "YYYY-MM-DD" + "HH:MM" read in the service calendar's time zone (what the dispatch board shows). */
async function serviceInstant(date: string, time: string): Promise<Date> {
  const { calendar } = await getSla();
  const [y, m, d] = date.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  if (!y || !m || !d || h === undefined || mi === undefined || Number.isNaN(h) || Number.isNaN(mi)) throw new ApiError("Pick a date and a start time.", 400);
  return zonedInstant(y, m, d, h, mi, calendar.timeZone);
}

export async function workOrderFormAction(id: string, _prev: FormState, form: FormData): Promise<FormState> {
  const kind = String(form.get("kind"));
  try {
    let payload: Record<string, unknown>;
    if (kind === "schedule") {
      const f = fields(form, ["technicianId", "date", "time", "hours"]);
      const start = await serviceInstant(f.date ?? "", f.time ?? "");
      const hours = Number(f.hours || "2");
      payload = { kind, technicianId: f.technicianId, start: start.toISOString(), end: new Date(start.getTime() + hours * 3_600_000).toISOString() };
    } else {
      const names: Record<string, string[]> = { status: ["to"], assign: ["technicianId"], note: ["body"], complete: ["resolution", "possibleComplaint", "offsiteReason"], cancel: ["reason"] };
      payload = { kind, ...fields(form, names[kind] ?? []) };
    }
    await apiFetch(`/work-orders/${id}/actions`, { method: "POST", body: JSON.stringify(payload) });
  } catch (e) {
    return { message: e instanceof ApiError ? e.message : "Couldn't reach the API." };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Saved." };
}

/** Plain (no message) version for one-click buttons like the status path. */
export async function workOrderAction(id: string, form: FormData) {
  const r = await workOrderFormAction(id, { message: "" }, form);
  if (!r.ok) throw new Error(r.message);
}

export async function createTechnicianAction(_prev: FormState, form: FormData): Promise<FormState> {
  try {
    const f = fields(form, ["name", "email", "phone", "region"]);
    await apiFetch("/technicians", { method: "POST", body: JSON.stringify({ ...f, skills: form.getAll("skills").map(String) }) });
  } catch (e) {
    return { message: e instanceof ApiError ? e.message : "Couldn't reach the API." };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Technician added." };
}

export async function technicianActiveAction(id: string, active: boolean) {
  await apiFetch(`/technicians/${id}/active`, { method: "POST", body: JSON.stringify({ active }) });
  revalidatePath("/", "layout");
}

// ─── Settings ─────────────────────────────────────────────────────────────────

async function saveJson(path: string, form: FormData, done: string): Promise<FormState> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(String(form.get("json") ?? ""));
  } catch {
    return { ok: false, message: "That isn't valid JSON. Check for a missing comma or quote." };
  }
  try {
    await apiFetch(path, { method: "PUT", body: JSON.stringify(parsed) });
  } catch (e) {
    return { ok: false, message: e instanceof ApiError ? e.message : "Couldn't reach the API." };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: done };
}

export async function saveSlaAction(_prev: FormState, form: FormData): Promise<FormState> {
  return saveJson("/settings/sla", form, "Saved. Every ticket's clocks now use these settings.");
}

export async function loadSampleDataAction(_prev: FormState, form: FormData): Promise<FormState> {
  try {
    const { message } = await apiFetch<{ message: string }>("/admin/sample-data", { method: "POST", body: JSON.stringify({ confirm: String(form.get("confirm") ?? "").trim() }) });
    revalidatePath("/", "layout");
    return { ok: true, message };
  } catch (e) {
    return { message: e instanceof ApiError ? e.message : "Couldn't reach the API." };
  }
}

export async function saveComplaintSettingsAction(_prev: FormState, form: FormData): Promise<FormState> {
  return saveJson("/settings/complaint", form, "Saved. Ticket screening now uses these questions and triggers.");
}

export async function saveReferencesAction(_prev: FormState, form: FormData): Promise<FormState> {
  return saveJson("/settings/references", form, "Saved. Field popups now use this library.");
}

export async function saveMacrosAction(_prev: FormState, form: FormData): Promise<FormState> {
  return saveJson("/settings/macros", form, "Saved. The assistant now uses these standard responses.");
}

// ─── Assistant ────────────────────────────────────────────────────────────────
// The assistant only proposes. Applying a proposal goes through the same ticket and work order
// endpoints as the forms, with an `assist` mark so the event history shows what the assistant drafted.

export type AssistOutcome = { ok: true; result: AssistResult } | { ok: false; message: string };

export async function assistCommandAction(ticketId: string, instruction: string): Promise<AssistOutcome> {
  try {
    return { ok: true, result: await apiFetch<AssistResult>("/assist/command", { method: "POST", body: JSON.stringify({ ticketId, instruction }), headers: await visitorHeader() }) };
  } catch (e) {
    return { ok: false, message: e instanceof ApiError ? e.message : "Couldn't reach the API." };
  }
}

export async function applyProposalAction(ticketId: string, proposal: Proposal, mark: { instruction: string; edited: boolean }): Promise<FormState> {
  try {
    // Server actions take any JSON from the browser: validate the proposal before building API calls from it.
    const parsed = proposalSchema.safeParse(proposal);
    if (!parsed.success) return { ok: false, message: `That proposal isn't valid: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}` };
    const p = parsed.data;
    const sources = "sources" in p ? p.sources : [];
    const assist = { instruction: mark.instruction, edited: mark.edited, sources };
    if (p.kind === "work_order") {
      await apiFetch("/work-orders", {
        method: "POST",
        body: JSON.stringify({ summary: p.summary, type: p.type, priority: p.priority, ticketId, assist }),
      });
    } else {
      const payload = "body" in p ? { kind: p.kind, body: p.body, assist } : { kind: p.kind, to: p.to, assist };
      await apiFetch(`/tickets/${ticketId}/actions`, { method: "POST", body: JSON.stringify(payload) });
    }
  } catch (e) {
    return { ok: false, message: e instanceof ApiError ? e.message : "Couldn't reach the API." };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Applied." };
}

export type CallOutcome = { ok: true; insight: CallInsight } | { ok: false; message: string };

export async function analyzeCallAction(lines: CallLine[]): Promise<CallOutcome> {
  try {
    return { ok: true, insight: await apiFetch<CallInsight>("/assist/call", { method: "POST", body: JSON.stringify({ lines }), headers: await visitorHeader() }) };
  } catch (e) {
    return { ok: false, message: e instanceof ApiError ? e.message : "Couldn't reach the API." };
  }
}

/** Create a ticket from a call: linked records from the insight, awareness = when the call started, transcript as a note. */
export async function createTicketFromCallAction(input: {
  subject: string; requester: string; type: string; priority: string; startedAt: string;
  accountId: string | null; contactId: string | null; assetId: string | null; note: string;
  /** Set on a retry after the ticket was created but the note failed: only the note is saved again. */
  ticketId?: string;
}): Promise<FormState & { ticketId?: string }> {
  let id: string;
  if (input.ticketId) {
    id = input.ticketId;
  } else {
    try {
      ({ id } = await apiFetch<{ id: string }>("/tickets", {
        method: "POST",
        body: JSON.stringify({
          subject: input.subject, requester: input.requester, type: input.type, priority: input.priority, awareAt: input.startedAt,
          accountId: input.accountId ?? "", contactId: input.contactId ?? "", assetId: input.assetId ?? "",
        }),
      }));
    } catch (e) {
      return { ok: false, message: e instanceof ApiError ? e.message : "Couldn't reach the API." };
    }
  }
  try {
    await apiFetch(`/tickets/${id}/actions`, {
      method: "POST",
      body: JSON.stringify({ kind: "note", body: input.note, assist: { instruction: "Call assistant: ticket created from a call", edited: false, sources: [] } }),
    });
  } catch (e) {
    const msg = (e instanceof ApiError ? e.message : "Couldn't reach the API").replace(/\.$/, "");
    revalidatePath("/", "layout");
    return { ok: false, message: `Ticket created, but the transcript note wasn't saved: ${msg}. Click Create ticket again to retry saving the note.`, ticketId: id };
  }
  revalidatePath("/", "layout");
  redirect(`/tickets/${id}`);
}
