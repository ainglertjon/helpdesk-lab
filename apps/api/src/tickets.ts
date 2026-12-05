import { computeClocks, type ClockView, type SlaSettings, type TicketEvent, type TicketForClocks, type TicketState } from "@helpdesk-lab/shared";
import type { Prisma } from "@prisma/client";
import { prisma } from "./db.js";
import { getSlaSettings } from "./settings.js";

const withEvents = { events: { orderBy: { at: "asc" } } } satisfies Prisma.TicketInclude;
type TicketRow = Prisma.TicketGetPayload<{ include: typeof withEvents }>;

function toClockInput(t: TicketRow): TicketForClocks {
  return {
    priority: t.priority as TicketForClocks["priority"],
    type: t.type as TicketForClocks["type"],
    createdAt: t.createdAt,
    awareAt: t.awareAt,
    events: t.events.map((e) => ({ type: e.type as TicketEvent["type"], at: e.at, detail: (e.detail ?? undefined) as Record<string, unknown> | undefined })),
  };
}

/** The only place clocks are attached to tickets, so the list and the detail page always agree. */
function present(t: TicketRow, settings: SlaSettings, now: Date): TicketRow & { clocks: ClockView[] } {
  return { ...t, clocks: computeClocks(toClockInput(t), now, settings) };
}

export async function listTickets() {
  const [rows, settings] = await Promise.all([
    prisma.ticket.findMany({ include: withEvents, orderBy: { createdAt: "desc" }, take: 200 }),
    getSlaSettings(),
  ]);
  const now = new Date();
  return rows.map((t) => present(t, settings, now));
}

export async function getTicket(id: string) {
  const [row, settings] = await Promise.all([prisma.ticket.findUnique({ where: { id }, include: withEvents }), getSlaSettings()]);
  return row ? present(row, settings, new Date()) : null;
}

export async function createTicket(input: { subject: string; requester: string; type: string; priority: string; awareAt?: Date | null }, actor: string) {
  const t = await prisma.ticket.create({
    data: { ...input, awareAt: input.awareAt ?? null, events: { create: { type: "created", actor } } },
  });
  return t.id;
}

export type TicketAction =
  | { kind: "reply"; body: string }
  | { kind: "note"; body: string }
  | { kind: "state"; to: TicketState }
  | { kind: "priority"; to: string }
  | { kind: "workaround"; body: string };

/** Every change writes the ticket and its event in one transaction. */
export async function applyAction(id: string, action: TicketAction, actor: string) {
  await prisma.$transaction(async (tx) => {
    const t = await tx.ticket.findUniqueOrThrow({ where: { id } });
    switch (action.kind) {
      case "reply":
        await tx.ticketEvent.create({ data: { ticketId: id, type: "reply_sent", body: action.body, actor } });
        if (t.state === "new") await setState(tx, t.id, t.state, "open", actor);
        break;
      case "note":
        await tx.ticketEvent.create({ data: { ticketId: id, type: "note_added", body: action.body, actor } });
        break;
      case "workaround":
        await tx.ticketEvent.create({ data: { ticketId: id, type: "workaround_recorded", body: action.body, actor } });
        break;
      case "state":
        if (action.to !== t.state) await setState(tx, t.id, t.state, action.to, actor);
        break;
      case "priority":
        if (action.to !== t.priority) {
          await tx.ticket.update({ where: { id }, data: { priority: action.to } });
          await tx.ticketEvent.create({ data: { ticketId: id, type: "priority_changed", detail: { from: t.priority, to: action.to }, actor } });
        }
        break;
    }
  });
}

async function setState(tx: Prisma.TransactionClient, id: string, from: string, to: string, actor: string) {
  await tx.ticket.update({ where: { id }, data: { state: to } });
  await tx.ticketEvent.create({ data: { ticketId: id, type: "state_changed", detail: { from, to }, actor } });
}
