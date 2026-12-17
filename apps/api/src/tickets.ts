import {
  computeClocks, DEFAULT_ASSESSMENT, firedTriggers, isReportable, suggestDecision,
  type Answer, type ComplaintSettings,
  type AccountTier, type Assessment, type ClockView, type ComplaintStatus, type IvdrDecision, type MdrDecision, type PatientImpact,
  type Regime, type SlaSettings, type TicketEvent, type TicketForClocks, type TicketState,
} from "@helpdesk-lab/shared";
import type { Prisma } from "@prisma/client";
import { prisma } from "./db.js";
import { getComplaintSettings, getSlaSettings } from "./settings.js";

const withDetail = {
  events: { orderBy: { at: "asc" } },
  account: { select: { id: true, name: true, tier: true } },
  contact: { select: { id: true, name: true, email: true, phone: true, role: true } },
  asset: { select: { id: true, model: true, serialNumber: true, productLine: true, status: true, udiDi: true } },
} satisfies Prisma.TicketInclude;
type TicketRow = Prisma.TicketGetPayload<{ include: typeof withDetail }>;

const readAssessment = (t: { assessment: Prisma.JsonValue | null }): Assessment => ({ ...DEFAULT_ASSESSMENT, ...(t.assessment as Partial<Assessment> | null) });

function toClockInput(t: TicketRow): TicketForClocks {
  return {
    priority: t.priority as TicketForClocks["priority"],
    type: t.type as TicketForClocks["type"],
    createdAt: t.createdAt,
    awareAt: t.awareAt,
    accountTier: (t.account?.tier as AccountTier | undefined) ?? null,
    assessment: readAssessment(t),
    events: t.events.map((e) => {
      const detail = (e.detail ?? undefined) as Record<string, unknown> | undefined;
      // A report can be recorded after the fact: its clock stops at the stated submission time.
      const at = e.type === "report_submitted" && typeof detail?.submittedAt === "string" ? new Date(detail.submittedAt) : e.at;
      return { type: e.type as TicketEvent["type"], at, detail };
    }),
  };
}

/** The only place clocks are attached to tickets, so every page agrees. */
function present(t: TicketRow, settings: SlaSettings, now: Date): Omit<TicketRow, "assessment"> & { assessment: Assessment; clocks: ClockView[] } {
  return { ...t, assessment: readAssessment(t), clocks: computeClocks(toClockInput(t), now, settings) };
}

/** Tickets matching a filter, newest first, with clocks. */
export async function presentMany(where: Prisma.TicketWhereInput = {}, take = 200) {
  const [rows, settings] = await Promise.all([
    prisma.ticket.findMany({ where, include: withDetail, orderBy: { createdAt: "desc" }, take }),
    getSlaSettings(),
  ]);
  const now = new Date();
  return rows.map((t) => present(t, settings, now));
}

export const listTickets = () => presentMany();

export async function getTicket(id: string) {
  const [row, settings] = await Promise.all([prisma.ticket.findUnique({ where: { id }, include: withDetail }), getSlaSettings()]);
  return row ? present(row, settings, new Date()) : null;
}

export class LinkError extends Error {}

interface Links { accountId?: string | null; contactId?: string | null; assetId?: string | null }

/**
 * Resolve and check links: a contact or asset implies its account, and everything linked
 * must belong to the same account.
 */
async function resolveLinks(tx: Prisma.TransactionClient, l: Links) {
  const contact = l.contactId ? await tx.contact.findUnique({ where: { id: l.contactId } }) : null;
  const asset = l.assetId ? await tx.asset.findUnique({ where: { id: l.assetId } }) : null;
  if (l.contactId && !contact) throw new LinkError("That contact doesn't exist.");
  if (l.assetId && !asset) throw new LinkError("That instrument doesn't exist.");
  const accountId = l.accountId ?? contact?.accountId ?? asset?.accountId ?? null;
  if (accountId && !(await tx.account.findUnique({ where: { id: accountId } }))) throw new LinkError("That account doesn't exist.");
  if (contact && contact.accountId !== accountId) throw new LinkError("The contact belongs to a different account.");
  if (asset && asset.accountId !== accountId) throw new LinkError("The instrument belongs to a different account.");
  return { accountId, contactId: contact?.id ?? null, assetId: asset?.id ?? null, contactEmail: contact?.email ?? null };
}

export async function createTicket(input: { subject: string; requester?: string | null; type: string; priority: string; awareAt?: Date | null } & Links, actor: string) {
  return prisma.$transaction(async (tx) => {
    const links = await resolveLinks(tx, input);
    const requester = input.requester || links.contactEmail;
    if (!requester) throw new LinkError("Give a requester email or pick a contact.");
    const t = await tx.ticket.create({
      data: {
        subject: input.subject, type: input.type, priority: input.priority, requester, awareAt: input.awareAt ?? null,
        accountId: links.accountId, contactId: links.contactId, assetId: links.assetId,
        events: { create: { type: "created", actor } },
      },
    });
    return t.id;
  });
}

/** Present when the agent applied an assistant proposal; stored in the event detail so history shows it. */
export interface AssistMark { instruction: string; edited: boolean; sources: string[] }
const assistDetail = (a?: AssistMark) => (a ? { assist: { ...a } } : undefined);

export type TicketAction =
  | { kind: "reply"; body: string; assist?: AssistMark }
  | { kind: "note"; body: string; assist?: AssistMark }
  | { kind: "state"; to: TicketState; assist?: AssistMark }
  | { kind: "priority"; to: string; assist?: AssistMark }
  | { kind: "workaround"; body: string; assist?: AssistMark }
  | { kind: "links"; accountId: string | null; contactId: string | null; assetId: string | null }
  | { kind: "complaint"; to: ComplaintStatus; rationale: string }
  | { kind: "impact"; to: PatientImpact; rationale?: string | null }
  | { kind: "reportability"; regime: Regime; to: MdrDecision | IvdrDecision; rationale: string }
  | { kind: "report_submitted"; regime: Regime; reference: string; submittedAt?: Date | null }
  | { kind: "screening"; answers: Record<string, Answer>; manualTriggers: string[]; note?: string | null };

/** Every change writes the ticket and its event in one transaction. */
export async function applyAction(id: string, action: TicketAction, actor: string) {
  const complaintSettings = await getComplaintSettings();
  await prisma.$transaction(async (tx) => {
    await applyInTx(tx, id, action, actor, complaintSettings);
    // Anything that can change a hard trigger re-checks them; a fired trigger makes the ticket a complaint.
    if (["complaint", "impact", "screening", "links"].includes(action.kind)) await recheckTriggers(tx, id, complaintSettings);
  });
}

/** Is there another complaint on this instrument within the repeat window? */
async function hasRecentRepeat(tx: Prisma.TransactionClient, t: { id: string; assetId: string | null }, s: ComplaintSettings) {
  const trig = s.triggers.find((x) => x.kind === "repeat");
  if (!trig || !t.assetId) return false;
  const since = new Date(Date.now() - (trig.windowDays ?? 90) * 86_400_000);
  const n = await tx.ticket.count({
    where: { id: { not: t.id }, assetId: t.assetId, createdAt: { gte: since }, assessment: { path: ["complaint"], equals: "complaint" } },
  });
  return n > 0;
}

async function recheckTriggers(tx: Prisma.TransactionClient, id: string, s: ComplaintSettings) {
  const t = await tx.ticket.findUniqueOrThrow({ where: { id } });
  const a = readAssessment(t);
  const fired = firedTriggers(a, s, { repeat: await hasRecentRepeat(tx, t, s) });
  const changed = JSON.stringify(fired) !== JSON.stringify(a.firedTriggers ?? []);
  const force = fired.length > 0 && a.complaint !== "complaint";
  if (!changed && !force) return;
  await tx.ticket.update({ where: { id }, data: { assessment: { ...a, firedTriggers: fired, ...(force ? { complaint: "complaint" } : {}) } as unknown as Prisma.InputJsonValue } });
  if (force) {
    const labels = fired.map((f) => s.triggers.find((x) => x.id === f)?.label ?? f).join("; ");
    await tx.ticketEvent.create({
      data: { ticketId: id, type: "complaint_decided", detail: { from: a.complaint, to: "complaint", triggers: fired }, body: `Hard trigger: ${labels}`, actor: "system (hard trigger)" },
    });
  }
}

async function applyInTx(tx: Prisma.TransactionClient, id: string, action: TicketAction, actor: string, complaintSettings: ComplaintSettings) {
    const t = await tx.ticket.findUniqueOrThrow({ where: { id } });
    switch (action.kind) {
      case "reply":
        await tx.ticketEvent.create({ data: { ticketId: id, type: "reply_sent", body: action.body, actor, detail: assistDetail(action.assist) } });
        if (t.state === "new") await setState(tx, t.id, t.state, "open", actor);
        break;
      case "note":
        await tx.ticketEvent.create({ data: { ticketId: id, type: "note_added", body: action.body, actor, detail: assistDetail(action.assist) } });
        break;
      case "workaround":
        await tx.ticketEvent.create({ data: { ticketId: id, type: "workaround_recorded", body: action.body, actor, detail: assistDetail(action.assist) } });
        break;
      case "state":
        if (action.to !== t.state) await setState(tx, t.id, t.state, action.to, actor, action.assist);
        break;
      case "priority":
        if (action.to !== t.priority) {
          await tx.ticket.update({ where: { id }, data: { priority: action.to } });
          await tx.ticketEvent.create({ data: { ticketId: id, type: "priority_changed", detail: { from: t.priority, to: action.to, ...assistDetail(action.assist) }, actor } });
        }
        break;
      case "links": {
        const l = await resolveLinks(tx, action);
        const from = { accountId: t.accountId, contactId: t.contactId, assetId: t.assetId };
        const to = { accountId: l.accountId, contactId: l.contactId, assetId: l.assetId };
        if (JSON.stringify(from) === JSON.stringify(to)) break;
        await tx.ticket.update({ where: { id }, data: to });
        await tx.ticketEvent.create({ data: { ticketId: id, type: "links_changed", detail: { from, to }, actor } });
        break;
      }
      case "complaint":
      case "impact":
      case "reportability":
      case "report_submitted":
      case "screening":
        await assess(tx, t, action, actor, complaintSettings);
        break;
    }
}

/** Complaint and reportability changes: update the stored assessment and append an event explaining it. */
async function assess(
  tx: Prisma.TransactionClient,
  t: { id: string; assetId: string | null; assessment: Prisma.JsonValue | null; awareAt: Date | null; createdAt: Date },
  action: Extract<TicketAction, { kind: "complaint" | "impact" | "reportability" | "report_submitted" | "screening" }>,
  actor: string,
  s: ComplaintSettings,
) {
  const a = readAssessment(t);
  const save = (next: Assessment) => tx.ticket.update({ where: { id: t.id }, data: { assessment: next as unknown as Prisma.InputJsonValue } });
  const event = (type: string, detail: Prisma.InputJsonValue, body?: string | null) =>
    tx.ticketEvent.create({ data: { ticketId: t.id, type, detail, body: body || null, actor } });

  switch (action.kind) {
    case "screening": {
      const known = new Set(s.questions.map((q) => q.id));
      const manual = new Set(s.triggers.filter((x) => x.kind === "manual").map((x) => x.id));
      const answers = Object.fromEntries(Object.entries(action.answers).filter(([k]) => known.has(k)));
      const manualTriggers = action.manualTriggers.filter((x) => manual.has(x));
      await save({ ...a, answers, manualTriggers });
      await event("screening_updated", { answers, manualTriggers, suggestion: suggestDecision(answers, s) }, action.note);
      return;
    }
    case "complaint": {
      if (action.to === a.complaint) return;
      if (action.to !== "complaint" && (isReportable("mdr", a) || isReportable("ivdr", a))) {
        throw new LinkError("This ticket has a reportable decision. Change the reportability decisions first.");
      }
      if (action.to !== "complaint") {
        const fired = firedTriggers(a, s, { repeat: await hasRecentRepeat(tx, t, s) });
        if (fired.length) {
          const labels = fired.map((f) => s.triggers.find((x) => x.id === f)?.label ?? f).join("; ");
          throw new LinkError(`A hard trigger applies (${labels}), so this must stay a complaint.`);
        }
        if (action.to === "not_complaint" && suggestDecision(a.answers, s) === "complaint" && action.rationale.trim().length < s.overrideMinChars) {
          throw new LinkError(`The screening answers point to a complaint. To record "Not a complaint", write a justification of at least ${s.overrideMinChars} characters.`);
        }
      }
      await save({ ...a, complaint: action.to });
      await event("complaint_decided", { from: a.complaint, to: action.to }, action.rationale);
      return;
    }
    case "impact": {
      if (action.to === a.patientImpact) return;
      await save({ ...a, patientImpact: action.to });
      await event("impact_changed", { from: a.patientImpact, to: action.to }, action.rationale);
      return;
    }
    case "reportability": {
      const from = action.regime === "mdr" ? a.mdr : a.ivdr;
      if (action.to === from) return;
      const next = action.regime === "mdr" ? { ...a, mdr: action.to as MdrDecision } : { ...a, ivdr: action.to as IvdrDecision };
      if (isReportable(action.regime, next) && a.complaint !== "complaint") {
        throw new LinkError("Record this ticket as a complaint before marking it reportable.");
      }
      const submitted = action.regime === "mdr" ? a.mdrSubmitted : a.ivdrSubmitted;
      if (submitted && !isReportable(action.regime, next)) {
        throw new LinkError("A report was already submitted for this regime, so it can't be changed to not reportable here.");
      }
      await save(next);
      await event("reportability_set", { regime: action.regime, from, to: action.to }, action.rationale);
      return;
    }
    case "report_submitted": {
      if (!isReportable(action.regime, a)) throw new LinkError("Mark the ticket reportable for this regime first.");
      if (action.regime === "mdr" ? a.mdrSubmitted : a.ivdrSubmitted) throw new LinkError("A report is already recorded for this regime.");
      const now = new Date();
      const at = action.submittedAt ?? now;
      if (at > now) throw new LinkError("The submission time can't be in the future.");
      if (at < (t.awareAt ?? t.createdAt)) throw new LinkError("The submission time can't be before the awareness date.");
      const submission = { at: at.toISOString(), reference: action.reference };
      await save(action.regime === "mdr" ? { ...a, mdrSubmitted: submission } : { ...a, ivdrSubmitted: submission });
      await event("report_submitted", { regime: action.regime, reference: action.reference, submittedAt: submission.at });
      return;
    }
  }
}

async function setState(tx: Prisma.TransactionClient, id: string, from: string, to: string, actor: string, assist?: AssistMark) {
  await tx.ticket.update({ where: { id }, data: { state: to } });
  await tx.ticketEvent.create({ data: { ticketId: id, type: "state_changed", detail: { from, to, ...assistDetail(assist) }, actor } });
}
