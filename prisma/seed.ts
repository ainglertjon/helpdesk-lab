// Synthetic demo data. Safe to run repeatedly: it clears tickets first.
import { PrismaClient } from "@prisma/client";
import { DEFAULT_SLA_SETTINGS } from "@helpdesk-lab/shared";

const prisma = new PrismaClient();
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000);

interface Seed {
  subject: string; requester: string; type: string; priority: string; state: string; createdHoursAgo: number; awareHoursAgo?: number;
  events: { type: string; hoursAgo: number; detail?: object; body?: string }[];
}

const TICKETS: Seed[] = [
  { subject: "Can't export last month's report", requester: "ana@example.com", type: "question", priority: "normal", state: "new", createdHoursAgo: 3, events: [] },
  { subject: "Checkout page returns 500", requester: "ops@example.org", type: "incident", priority: "urgent", state: "open", createdHoursAgo: 2, awareHoursAgo: 6,
    events: [{ type: "reply_sent", hoursAgo: 1.5, body: "We're looking at it now." }, { type: "state_changed", hoursAgo: 1.5, detail: { from: "new", to: "open" } }] },
  { subject: "Add SSO for our team", requester: "lee@example.net", type: "request", priority: "low", state: "pending_customer", createdHoursAgo: 50,
    events: [{ type: "reply_sent", hoursAgo: 46, body: "Which identity provider do you use?" }, { type: "state_changed", hoursAgo: 46, detail: { from: "new", to: "pending_customer" } }] },
  { subject: "Dashboard loads slowly", requester: "kim@example.com", type: "incident", priority: "high", state: "open", createdHoursAgo: 30,
    events: [{ type: "state_changed", hoursAgo: 29, detail: { from: "new", to: "open" } }] },
  { subject: "Love the new dark mode", requester: "sam@example.com", type: "feedback", priority: "low", state: "resolved", createdHoursAgo: 80,
    events: [{ type: "reply_sent", hoursAgo: 79, body: "Thanks!" }, { type: "state_changed", hoursAgo: 78.5, detail: { from: "new", to: "resolved" } }] },
];

async function main() {
  // This wipes every ticket. Refuse to run against anything but a local database unless forced.
  const host = new URL(process.env.DATABASE_URL ?? "postgresql://localhost").hostname;
  if (!["localhost", "127.0.0.1", "::1"].includes(host) && !process.argv.includes("--force")) {
    throw new Error(`Seeding deletes all tickets. ${host} isn't local; rerun with --force if you really mean it.`);
  }
  await prisma.setting.upsert({ where: { key: "sla" }, create: { key: "sla", value: DEFAULT_SLA_SETTINGS as object }, update: {} });
  await prisma.ticketEvent.deleteMany();
  await prisma.ticket.deleteMany();
  for (const t of TICKETS) {
    const createdAt = hoursAgo(t.createdHoursAgo);
    await prisma.ticket.create({
      data: {
        subject: t.subject, requester: t.requester, type: t.type, priority: t.priority, state: t.state, createdAt,
        awareAt: t.awareHoursAgo !== undefined ? hoursAgo(t.awareHoursAgo) : null,
        events: {
          create: [
            { type: "created", actor: "seed", at: createdAt },
            ...t.events.map((e) => ({ type: e.type, actor: "agent@example.com", at: hoursAgo(e.hoursAgo), detail: e.detail, body: e.body })),
          ],
        },
      },
    });
  }
  console.log(`Seeded ${TICKETS.length} tickets.`);
}

main().finally(() => prisma.$disconnect());
