// Field service: technicians, work orders and the dispatch board.
import {
  computeWorkOrderClocks, statusBlocker,
  type AccountTier, type Priority, type WorkOrderStatus,
} from "@helpdesk-lab/shared";
import type { Prisma } from "@prisma/client";
import { prisma } from "./db.js";
import { getSlaSettings } from "./settings.js";
import { LinkError, type AssistMark } from "./tickets.js";

// ─── Technicians ──────────────────────────────────────────────────────────────

export const listTechnicians = () => prisma.technician.findMany({ orderBy: [{ active: "desc" }, { name: "asc" }] });

export async function createTechnician(data: { name: string; email: string; phone?: string | null; region?: string | null; skills: string[] }) {
  return (await prisma.technician.create({ data })).id;
}

export async function setTechnicianActive(id: string, active: boolean) {
  await prisma.technician.update({ where: { id }, data: { active } });
}

// ─── Work orders ──────────────────────────────────────────────────────────────

const withDetail = {
  events: { orderBy: { at: "asc" } },
  account: { select: { id: true, name: true, tier: true, city: true, region: true } },
  asset: { select: { id: true, model: true, serialNumber: true, productLine: true, status: true, location: true } },
  technician: { select: { id: true, name: true, email: true, phone: true, skills: true } },
  ticket: { select: { id: true, number: true, subject: true } },
} satisfies Prisma.WorkOrderInclude;
type WorkOrderRow = Prisma.WorkOrderGetPayload<{ include: typeof withDetail }>;

const DONE = ["completed", "cancelled"];

function present(w: WorkOrderRow, settings: Awaited<ReturnType<typeof getSlaSettings>>, now: Date) {
  const statusChanges = w.events
    .filter((e) => e.type === "status_changed")
    .map((e) => ({ to: (e.detail as { to: WorkOrderStatus }).to, at: e.at }));
  const clocks = computeWorkOrderClocks(
    { priority: w.priority as Priority, createdAt: w.createdAt, accountTier: (w.account.tier as AccountTier) ?? null, statusChanges },
    now, settings,
  );
  // Does the assigned technician cover this instrument's product line?
  const skillGap = !!(w.technician && w.asset && !w.technician.skills.includes(w.asset.productLine));
  return { ...w, clocks, skillGap };
}

export async function listWorkOrders(where: Prisma.WorkOrderWhereInput = {}, take = 300) {
  const [rows, settings] = await Promise.all([
    prisma.workOrder.findMany({ where, include: withDetail, orderBy: { createdAt: "desc" }, take }),
    getSlaSettings(),
  ]);
  const now = new Date();
  return rows.map((w) => present(w, settings, now));
}

export async function getWorkOrder(id: string) {
  const [row, settings] = await Promise.all([prisma.workOrder.findUnique({ where: { id }, include: withDetail }), getSlaSettings()]);
  return row ? present(row, settings, new Date()) : null;
}

export async function createWorkOrder(input: {
  summary: string; type: string; priority?: string | null; ticketId?: string | null; accountId?: string | null; assetId?: string | null;
  /** Set when the agent applied an assistant proposal; recorded on the events so history shows it. */
  assist?: AssistMark;
}, actor: string) {
  const detail = input.assist ? { assist: { ...input.assist } } : undefined;
  return prisma.$transaction(async (tx) => {
    const ticket = input.ticketId ? await tx.ticket.findUnique({ where: { id: input.ticketId } }) : null;
    if (input.ticketId && !ticket) throw new LinkError("That ticket doesn't exist.");
    const assetId = input.assetId ?? ticket?.assetId ?? null;
    const asset = assetId ? await tx.asset.findUnique({ where: { id: assetId } }) : null;
    if (assetId && !asset) throw new LinkError("That instrument doesn't exist.");
    const accountId = input.accountId ?? ticket?.accountId ?? asset?.accountId ?? null;
    if (!accountId) throw new LinkError("A work order needs an account. Link the ticket to a lab first, or pick one.");
    if (asset && asset.accountId !== accountId) throw new LinkError("The instrument belongs to a different account.");
    if (ticket?.accountId && ticket.accountId !== accountId) throw new LinkError("The ticket belongs to a different account.");
    const priority = input.priority ?? ticket?.priority ?? "normal";
    const w = await tx.workOrder.create({
      data: {
        summary: input.summary, type: input.type, priority, ticketId: ticket?.id ?? null, accountId, assetId: asset?.id ?? null,
        events: { create: [{ type: "created", actor, detail }, { type: "status_changed", detail: { from: null, to: "new" }, actor }] },
      },
    });
    if (ticket) {
      await tx.ticketEvent.create({ data: { ticketId: ticket.id, type: "note_added", body: `Work order WO-${String(w.number).padStart(5, "0")} created: ${input.summary}`, actor, detail } });
    }
    return w.id;
  });
}

export type WorkOrderAction =
  | { kind: "status"; to: WorkOrderStatus }
  | { kind: "assign"; technicianId: string | null }
  | { kind: "schedule"; technicianId: string; start: Date; end: Date }
  | { kind: "note"; body: string }
  | { kind: "complete"; resolution: string; possibleComplaint: boolean; offsiteReason?: string | null }
  | { kind: "cancel"; reason: string };

export async function applyWorkOrderAction(id: string, action: WorkOrderAction, actor: string) {
  await prisma.$transaction(async (tx) => {
    const w = await tx.workOrder.findUniqueOrThrow({ where: { id }, include: { technician: true } });
    if (DONE.includes(w.status) && action.kind !== "note") throw new LinkError(`This work order is ${w.status}. Add a note instead.`);
    const event = (type: string, detail?: Prisma.InputJsonValue, body?: string | null) =>
      tx.workOrderEvent.create({ data: { workOrderId: id, type, detail, body: body ?? null, actor } });
    const setStatus = async (to: WorkOrderStatus) => {
      if (to === w.status) return;
      await tx.workOrder.update({ where: { id }, data: { status: to } });
      await event("status_changed", { from: w.status, to });
    };

    switch (action.kind) {
      case "status": {
        if (action.to === "cancelled") throw new LinkError("Use Cancel work order, which records a reason.");
        const blocker = statusBlocker(action.to, w);
        if (blocker) throw new LinkError(blocker);
        await setStatus(action.to);
        return;
      }
      case "assign": {
        const tech = action.technicianId ? await tx.technician.findUnique({ where: { id: action.technicianId } }) : null;
        if (action.technicianId && !tech?.active) throw new LinkError("Pick an active technician.");
        if (!tech && !["new", "scheduled"].includes(w.status)) throw new LinkError("A technician is already dispatched. Move the work order back to New first.");
        await tx.workOrder.update({ where: { id }, data: { technicianId: tech?.id ?? null, ...(tech ? {} : { scheduledStart: null, scheduledEnd: null }) } });
        await event("assigned", { from: w.technician?.name ?? null, to: tech?.name ?? null });
        if (!tech && w.status === "scheduled") await setStatus("new");
        return;
      }
      case "schedule": {
        if (action.end <= action.start) throw new LinkError("The end must be after the start.");
        const tech = await tx.technician.findUnique({ where: { id: action.technicianId } });
        if (!tech?.active) throw new LinkError("Pick an active technician.");
        const clash = await tx.workOrder.findFirst({
          where: {
            id: { not: id }, technicianId: tech.id, status: { notIn: DONE },
            scheduledStart: { lt: action.end }, scheduledEnd: { gt: action.start },
          },
        });
        if (clash) throw new LinkError(`${tech.name} is already booked then (WO-${String(clash.number).padStart(5, "0")}).`);
        await tx.workOrder.update({ where: { id }, data: { technicianId: tech.id, scheduledStart: action.start, scheduledEnd: action.end } });
        await event("scheduled", { technician: tech.name, start: action.start.toISOString(), end: action.end.toISOString() });
        if (w.status === "new") await setStatus("scheduled");
        return;
      }
      case "note":
        await event("note_added", undefined, action.body);
        return;
      case "complete": {
        if (!w.technicianId) throw new LinkError("Assign the technician who did the work first.");
        // Closing without anyone on site (remote fix, customer resolved it, duplicate…) needs a recorded reason.
        const wasOnSite = w.status === "on_site" || (await tx.workOrderEvent.count({
          where: { workOrderId: id, type: "status_changed", detail: { path: ["to"], equals: "on_site" } },
        })) > 0;
        const offsiteReason = action.offsiteReason?.trim() || null;
        if (!wasOnSite && (!offsiteReason || offsiteReason.length < 10)) {
          throw new LinkError("This work order never reached On site. Give a reason for completing it without a site visit (at least 10 characters).");
        }
        await tx.workOrder.update({ where: { id }, data: { resolution: action.resolution } });
        await event("completed", { possibleComplaint: action.possibleComplaint, withoutOnSite: !wasOnSite, ...(wasOnSite ? {} : { offsiteReason }) }, action.resolution);
        await setStatus("completed");
        // Servicing records must be reviewed for complaint content: flag it on the ticket.
        if (action.possibleComplaint && w.ticketId) {
          await tx.ticketEvent.create({
            data: {
              ticketId: w.ticketId, type: "note_added", actor,
              body: `Field service flagged a possible complaint on WO-${String(w.number).padStart(5, "0")}: ${action.resolution}`,
            },
          });
        }
        return;
      }
      case "cancel":
        await event("note_added", undefined, `Cancelled: ${action.reason}`);
        await setStatus("cancelled");
        return;
    }
  });
}

/** The dispatch board for one window: active technicians, their work orders, and the unscheduled queue. */
export async function board(from: Date, to: Date) {
  const [technicians, scheduled, unscheduled] = await Promise.all([
    prisma.technician.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    listWorkOrders({ status: { not: "cancelled" }, scheduledStart: { lt: to }, scheduledEnd: { gt: from } }),
    listWorkOrders({ status: { notIn: DONE }, OR: [{ technicianId: null }, { scheduledStart: null }] }),
  ]);
  return { technicians, scheduled, unscheduled };
}
