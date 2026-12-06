// Synthetic sample data: invented labs, people, instruments, tickets and work orders.
// CLIA numbers use the "99D" prefix and UDI-DIs start 999999 so they can't be mistaken for real ones.
// Used by prisma/seed.ts locally and by the 'Load sample data' button in Settings.
import type { PrismaClient } from "@prisma/client";

const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000);
const daysFromNow = (d: number) => new Date(Date.now() + d * 86_400_000);

const ACCOUNTS = [
  { key: "riverbend", name: "Riverbend Regional Medical Center", labType: "hospital_lab", tier: "enterprise", cliaNumber: "99D0000101", phone: "555-0101", city: "Riverbend", region: "CO" },
  { key: "northgate", name: "Northgate Reference Laboratories", labType: "reference_lab", tier: "premium", cliaNumber: "99D0000202", phone: "555-0202", city: "Northgate", region: "UT" },
  { key: "cedar", name: "Cedar County Public Health Laboratory", labType: "public_health_lab", tier: "standard", cliaNumber: "99D0000303", phone: "555-0303", city: "Cedar Falls", region: "WY" },
  { key: "lakeside", name: "Lakeside Family Clinic Lab", labType: "clinic_lab", tier: "standard", cliaNumber: "99D0000404", phone: "555-0404", city: "Lakeside", region: "NM" },
] as const;

const CONTACTS = [
  { key: "ana", account: "riverbend", name: "Ana Ortiz", email: "ana.ortiz@example.org", role: "micro_supervisor", phone: "555-0111" },
  { key: "ben", account: "riverbend", name: "Ben Hale", email: "ben.hale@example.org", role: "biomed_engineer", phone: "555-0112" },
  { key: "kim", account: "northgate", name: "Kim Park", email: "kim.park@example.net", role: "lab_director" },
  { key: "lee", account: "northgate", name: "Lee Moreno", email: "lee.moreno@example.net", role: "quality_manager" },
  { key: "sam", account: "cedar", name: "Sam Whitley", email: "sam.whitley@example.com", role: "medical_technologist" },
  { key: "rae", account: "lakeside", name: "Rae Lindqvist", email: "rae.lindqvist@example.com", role: "lab_director" },
] as const;

const ASSETS = [
  { key: "rb-bc", account: "riverbend", productLine: "blood_culture", model: "BC-480", serialNumber: "BC480-100231", udiDi: "99999900000011", location: "Core lab, bay 2", status: "in_service", installedDaysAgo: 700, warrantyDays: 30 },
  { key: "rb-ast", account: "riverbend", productLine: "id_ast", model: "AST-Prime 2", serialNumber: "ASTP2-004417", udiDi: "99999900000028", location: "Microbiology, bench 4", status: "down", installedDaysAgo: 400, warrantyDays: 330 },
  { key: "rb-ms", account: "riverbend", productLine: "maldi_tof", model: "MS-ID 3", serialNumber: "MSID3-000982", udiDi: "99999900000035", location: "Microbiology, ID room", status: "in_service", installedDaysAgo: 900, warrantyDays: -170 },
  { key: "ng-ast", account: "northgate", productLine: "id_ast", model: "AST-Prime 2", serialNumber: "ASTP2-005102", udiDi: "99999900000028", location: "Line 1", status: "degraded", installedDaysAgo: 200, warrantyDays: 530 },
  { key: "ng-sp", account: "northgate", productLine: "specimen_processor", model: "SP-200", serialNumber: "SP200-020045", udiDi: "99999900000042", location: "Accessioning", status: "in_service", installedDaysAgo: 60, warrantyDays: 670 },
  { key: "cc-bc", account: "cedar", productLine: "blood_culture", model: "BC-240", serialNumber: "BC240-007716", udiDi: "99999900000059", location: "Main lab", status: "in_service", installedDaysAgo: 1500, warrantyDays: -770 },
  { key: "ls-inc", account: "lakeside", productLine: "incubator", model: "IncuView 8", serialNumber: "IV8-001203", udiDi: "99999900000066", location: "Lab room 1", status: "in_service", installedDaysAgo: 120, warrantyDays: 610 },
] as const;

interface Seed {
  subject: string; type: string; priority: string; state: string; createdHoursAgo: number; awareHoursAgo?: number;
  contact: (typeof CONTACTS)[number]["key"]; asset?: (typeof ASSETS)[number]["key"];
  assessment?: object;
  events?: { type: string; hoursAgo: number; detail?: object; body?: string }[];
}

const TICKETS: Seed[] = [
  { subject: "AST analyzer down: incubation carousel error after power outage", type: "incident", priority: "urgent", state: "open", createdHoursAgo: 2, awareHoursAgo: 6, contact: "ana", asset: "rb-ast",
    events: [{ type: "reply_sent", hoursAgo: 1.5, body: "We're looking at it now. Can you send the error code from the event log?" }, { type: "state_changed", hoursAgo: 1.5, detail: { from: "new", to: "open" } }] },
  { subject: "Question about exporting monthly QC summary", type: "question", priority: "normal", state: "new", createdHoursAgo: 3, contact: "kim" },
  { subject: "Discrepant MIC result reported for a blood isolate; lab later confirmed by reference method", type: "incident", priority: "high", state: "open",
    createdHoursAgo: 30, awareHoursAgo: 52, contact: "lee", asset: "ng-ast",
    assessment: {
      complaint: "complaint", patientImpact: "erroneous_result_reported", mdr: "reportable_30_day", ivdr: "not_applicable",
      answers: { deficiency: "yes", released: "yes", service: "no", information_only: "no" },
      manualTriggers: [], firedTriggers: ["erroneous_result_reported"],
    },
    events: [
      { type: "state_changed", hoursAgo: 29, detail: { from: "new", to: "open" } },
      { type: "complaint_decided", hoursAgo: 28, detail: { from: "not_assessed", to: "complaint" }, body: "Customer alleges an incorrect MIC was reported to clinicians. Performance allegation, so this is a complaint." },
      { type: "impact_changed", hoursAgo: 28, detail: { from: "unknown", to: "erroneous_result_reported" }, body: "Susceptible call reported; reference method showed resistant. Therapy changed after the corrected report." },
      { type: "reportability_set", hoursAgo: 20, detail: { regime: "mdr", from: "not_assessed", to: "reportable_30_day" }, body: "Erroneous result reached the clinician and could contribute to serious injury if it recurred. 30-day report." },
    ] },
  { subject: "Blood culture bottle flagged positive late; customer asks if detection time is within spec", type: "feedback", priority: "normal", state: "open",
    createdHoursAgo: 20, awareHoursAgo: 22, contact: "ben", asset: "rb-bc",
    events: [{ type: "reply_sent", hoursAgo: 19, body: "Thanks. Could you share the bottle's run log so we can check time to detection?" }, { type: "state_changed", hoursAgo: 19, detail: { from: "new", to: "open" } }] },
  { subject: "Request: add second blood culture module", type: "request", priority: "low", state: "pending_customer", createdHoursAgo: 50, contact: "sam", asset: "cc-bc",
    events: [{ type: "reply_sent", hoursAgo: 46, body: "Happy to quote this. Which bay would the module go in?" }, { type: "state_changed", hoursAgo: 46, detail: { from: "new", to: "pending_customer" } }] },
  { subject: "Thanks for the quick incubator install", type: "feedback", priority: "low", state: "resolved", createdHoursAgo: 80, contact: "rae", asset: "ls-inc",
    events: [{ type: "reply_sent", hoursAgo: 79, body: "Thank you, glad it went smoothly!" }, { type: "state_changed", hoursAgo: 78.5, detail: { from: "new", to: "resolved" } }] },
];

const TECHNICIANS = [
  { key: "dana", name: "Dana Reyes", email: "dana.reyes@example.com", phone: "555-0901", region: "CO / WY", skills: ["id_ast", "maldi_tof", "blood_culture"] },
  { key: "marcus", name: "Marcus Webb", email: "marcus.webb@example.com", phone: "555-0902", region: "UT / NM", skills: ["specimen_processor", "incubator", "blood_culture"] },
  { key: "priya", name: "Priya Natarajan", email: "priya.natarajan@example.com", phone: "555-0903", region: "UT / CO", skills: ["id_ast", "maldi_tof"] },
] as const;

interface WorkOrderSeed {
  summary: string; type: string; priority: string; account: string; asset?: string; ticket?: string; tech?: string;
  createdHoursAgo: number; startHoursFromNow?: number; hours?: number; resolution?: string;
  /** Status history, oldest first; the last entry is the current status. */
  path: { to: string; hoursAgo: number }[];
}

const WORK_ORDERS: WorkOrderSeed[] = [
  { summary: "Replace incubation carousel drive; verify temperature mapping", type: "repair", priority: "urgent", account: "riverbend", asset: "rb-ast", ticket: "AST analyzer down",
    tech: "dana", createdHoursAgo: 1.4, startHoursFromNow: 0.5, hours: 4,
    path: [{ to: "new", hoursAgo: 1.4 }, { to: "scheduled", hoursAgo: 1.2 }, { to: "dispatched", hoursAgo: 1 }, { to: "en_route", hoursAgo: 0.5 }] },
  { summary: "Inspect AST analyzer optics after discrepant MIC; run QC panel", type: "repair", priority: "high", account: "northgate", asset: "ng-ast", ticket: "Discrepant MIC",
    createdHoursAgo: 18, path: [{ to: "new", hoursAgo: 18 }] },
  { summary: "Annual preventive maintenance, blood culture system", type: "preventive_maintenance", priority: "normal", account: "cedar", asset: "cc-bc",
    tech: "marcus", createdHoursAgo: 72, startHoursFromNow: 26, hours: 3,
    path: [{ to: "new", hoursAgo: 72 }, { to: "scheduled", hoursAgo: 70 }] },
  { summary: "Install digital plate incubator and support lab verification", type: "installation", priority: "normal", account: "lakeside", asset: "ls-inc", ticket: "Thanks for the quick",
    tech: "marcus", createdHoursAgo: 120, startHoursFromNow: -96, hours: 6,
    resolution: "Installed, leveled and connected to LIS. Ran manufacturer function checks; lab completed its verification plan.",
    path: [{ to: "new", hoursAgo: 120 }, { to: "scheduled", hoursAgo: 118 }, { to: "dispatched", hoursAgo: 97 }, { to: "on_site", hoursAgo: 95.5 }, { to: "completed", hoursAgo: 90 }] },
];

/** Replaces ALL tickets, work orders, technicians, labs, contacts and instruments with the sample set. Settings are kept. */
export async function loadSampleData(db: PrismaClient): Promise<string> {
  return db.$transaction(async (prisma) => {
    await prisma.workOrderEvent.deleteMany();
    await prisma.workOrder.deleteMany();
    await prisma.technician.deleteMany();
    await prisma.ticketEvent.deleteMany();
    await prisma.ticket.deleteMany();
    await prisma.asset.deleteMany();
    await prisma.contact.deleteMany();
    await prisma.account.deleteMany();

    const accountId: Record<string, string> = {};
    for (const { key, ...a } of ACCOUNTS) accountId[key] = (await prisma.account.create({ data: a })).id;

    const contact: Record<string, { id: string; email: string; accountId: string }> = {};
    for (const { key, account, ...c } of CONTACTS) {
      const row = await prisma.contact.create({ data: { ...c, accountId: accountId[account]! } });
      contact[key] = { id: row.id, email: row.email, accountId: row.accountId };
    }

    const assetId: Record<string, string> = {};
    for (const { key, account, installedDaysAgo, warrantyDays, ...a } of ASSETS) {
      assetId[key] = (await prisma.asset.create({ data: { ...a, accountId: accountId[account]!, installedAt: daysFromNow(-installedDaysAgo), warrantyEnd: daysFromNow(warrantyDays) } })).id;
    }

    const ticketId: Record<string, string> = {};
    for (const t of TICKETS) {
      const createdAt = hoursAgo(t.createdHoursAgo);
      const c = contact[t.contact]!;
      ticketId[t.subject] = (await prisma.ticket.create({
        data: {
          subject: t.subject, requester: c.email, type: t.type, priority: t.priority, state: t.state, createdAt,
          awareAt: t.awareHoursAgo !== undefined ? hoursAgo(t.awareHoursAgo) : null,
          accountId: c.accountId, contactId: c.id, assetId: t.asset ? assetId[t.asset]! : null,
          assessment: t.assessment,
          events: {
            create: [
              { type: "created", actor: "seed", at: createdAt },
              ...(t.events ?? []).map((e) => ({ type: e.type, actor: "agent@example.com", at: hoursAgo(e.hoursAgo), detail: e.detail, body: e.body })),
            ],
          },
        },
      })).id;
    }

    // ── Field service ──
    const techId: Record<string, string> = {};
    for (const { key, ...t } of TECHNICIANS) techId[key] = (await prisma.technician.create({ data: { ...t, skills: [...t.skills] } })).id;

    const ticketFor = (prefix: string) => Object.entries(ticketId).find(([s]) => s.startsWith(prefix))?.[1] ?? null;
    for (const w of WORK_ORDERS) {
      const createdAt = hoursAgo(w.createdHoursAgo);
      const start = w.startHoursFromNow !== undefined ? hoursAgo(-w.startHoursFromNow) : null;
      await prisma.workOrder.create({
        data: {
          summary: w.summary, type: w.type, priority: w.priority, status: w.path[w.path.length - 1]!.to, createdAt,
          ticketId: w.ticket ? ticketFor(w.ticket) : null, accountId: accountId[w.account]!, assetId: w.asset ? assetId[w.asset]! : null,
          technicianId: w.tech ? techId[w.tech]! : null,
          scheduledStart: start, scheduledEnd: start && w.hours ? new Date(start.getTime() + w.hours * 3_600_000) : null,
          resolution: w.resolution ?? null,
          events: {
            create: [
              { type: "created", actor: "seed", at: createdAt },
              ...w.path.map((p, i) => ({
                type: "status_changed", actor: "dispatch@example.com", at: hoursAgo(p.hoursAgo),
                detail: { from: i === 0 ? null : w.path[i - 1]!.to, to: p.to },
              })),
              ...(w.resolution ? [{ type: "completed", actor: "dispatch@example.com", at: hoursAgo(w.path[w.path.length - 1]!.hoursAgo), body: w.resolution, detail: { possibleComplaint: false } }] : []),
            ],
          },
        },
      });
    }
    return `Seeded ${ACCOUNTS.length} labs, ${CONTACTS.length} contacts, ${ASSETS.length} instruments, ${TICKETS.length} tickets, ${TECHNICIANS.length} technicians, ${WORK_ORDERS.length} work orders.`;
  }, { timeout: 120_000 });
}
