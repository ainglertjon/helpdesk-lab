import { timingSafeEqual } from "node:crypto";
import express, { type NextFunction, type Request, type Response } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { validationMessage } from "./errors.js";
import {
  ACCOUNT_TIERS, ANSWERS, ASSET_STATUSES, COMPLAINT_STATUSES, CONTACT_ROLES, IVDR_DECISIONS, LAB_TYPES, MDR_DECISIONS, PATIENT_IMPACTS,
  PRIORITIES, PRODUCT_LINES, REGIMES, TICKET_STATES, TICKET_TYPES, WORK_ORDER_STATUSES, WORK_ORDER_TYPES,
} from "@helpdesk-lab/shared";
import {
  applyWorkOrderAction, board, createTechnician, createWorkOrder, getWorkOrder, listTechnicians, listWorkOrders, setTechnicianActive,
  type WorkOrderAction,
} from "./dispatch.js";
import { report } from "./reports.js";
import { loadSampleData } from "./sample-data.js";
import { prisma } from "./db.js";
import { applyAction, createTicket, getTicket, LinkError, listTickets, type TicketAction } from "./tickets.js";
import {
  getComplaintSettings, getMacroSettings, getReferenceSettings, getSlaSettings, saveComplaintSettings, saveMacroSettings, saveReferenceSettings, saveSlaSettings,
} from "./settings.js";
import { runAssist, type AssistTicket } from "./assist.js";
import { analyzeCall, CallAssistError } from "./call-assist.js";
import { knowledge } from "./knowledge.js";
import { ASSIST_MODEL, AssistantUnavailable, liveCreateMessage } from "./model.js";
import {
  AssistBudget, Budget, callTooLongForDemo, DEMO_ASSIST_MAX_TOKENS, DEMO_ASSIST_MAX_TURNS, DEMO_CALL_TOO_LONG, DEMO_MISMATCH, DEMO_READ_ONLY, demoLimits,
  PUBLIC_DEMO_HEADER, publicDemo, VISITOR_HEADER, WRITE_MESSAGES,
} from "./demo.js";
import { createAccount, createAsset, createContact, directory, getAccount, getAsset, listAccounts, listAssets, listContacts, setAssetStatus } from "./crm.js";

// The Express app. index.ts starts it; integration tests start it on a random port.
export const app = express();
app.disable("x-powered-by");

// Public demo (PUBLIC_DEMO=1): settings are read-only, and the assistant and other writes are rate limited. See demo.ts.
const demo = publicDemo();
const limits = demoLimits();
const assistBudget = demo ? new AssistBudget(limits) : null;
const writeBudget = demo ? new Budget({ perVisitorPerHour: limits.writesPerVisitorPerHour, perDay: limits.writesPerDay }, WRITE_MESSAGES) : null;

app.use(express.json({ limit: demo ? "64kb" : "256kb" }));

// When API_TOKEN is set (always, in production), every route except /health needs
// "Authorization: Bearer <API_TOKEN>". Only the web app's server knows the token.
const apiToken = process.env.API_TOKEN;
if (!apiToken && process.env.NODE_ENV === "production") throw new Error("API_TOKEN must be set in production.");
app.use((req, res, next) => {
  if (!apiToken || req.path === "/health") { next(); return; }
  const given = Buffer.from(req.header("authorization") ?? "");
  const want = Buffer.from(`Bearer ${apiToken}`);
  if (given.length === want.length && timingSafeEqual(given, want)) { next(); return; }
  res.status(401).json({ error: "Missing or wrong API token." });
});

// The web app sends x-public-demo: 1 on every call when it runs as a public demo. If this API isn't one too, the site
// would be open with nothing limited, so refuse everything (including /health, so the web's /healthz?deep=1 shows it).
app.use((req, res, next) => {
  if (!demo && req.header(PUBLIC_DEMO_HEADER) === "1") { res.status(503).json({ error: DEMO_MISMATCH }); return; }
  next();
});

// The web app sends a hashed visitor id with every call (x-visitor), used only for the demo's limits.
const visitorOf = (req: Request) => (req.header(VISITOR_HEADER) ?? "").slice(0, 64) || "unknown";

// Public demo: every write (anything but GET, HEAD, OPTIONS) takes one from the write budget, except the two assistant
// routes, which take one from the assistant budget instead (spendAssist), so an assistant request isn't counted twice.
// The pattern mirrors Express's matching (case-insensitive, optional trailing slash).
const READS = new Set(["GET", "HEAD", "OPTIONS"]);
const ASSIST_ROUTE = /^\/assist\/(command|call)\/?$/i;
app.use((req, res, next) => {
  if (!writeBudget || READS.has(req.method) || ASSIST_ROUTE.test(req.path)) { next(); return; }
  const spend = writeBudget.take(visitorOf(req));
  if (spend.ok) { next(); return; }
  res.status(429).json({ error: spend.message });
});

/** On every settings and admin write route: refused in the public demo. Attached per route so it matches exactly what the route matches. */
function readOnlyInDemo(_req: Request, res: Response, next: NextFunction) {
  if (demo) { res.status(403).json({ error: DEMO_READ_ONLY }); return; }
  next();
}

/** In the public demo, takes one assistant request from the budget, or answers 429 and returns false. */
function spendAssist(req: Request, res: Response): boolean {
  if (!assistBudget) return true;
  const spend = assistBudget.take(visitorOf(req));
  if (spend.ok) return true;
  res.status(429).json({ error: spend.message });
  return false;
}

// No named users yet: every change is recorded as this actor.
const actorOf = (req: Request) => req.header("x-actor") ?? "agent@example.com";

// Empty form fields arrive as "" — treat them as absent.
const blank = (v: unknown) => (v === "" ? null : v);
const optText = (max: number) => z.preprocess(blank, z.string().trim().max(max).nullish());
const optId = z.preprocess(blank, z.string().uuid().nullish());
const optDate = z.preprocess(blank, z.coerce.date().nullish());

const newTicket = z.object({
  subject: z.string().trim().min(1).max(200),
  requester: z.preprocess(blank, z.string().trim().email().nullish()),
  type: z.enum(TICKET_TYPES),
  priority: z.enum(PRIORITIES),
  awareAt: optDate,
  accountId: optId,
  contactId: optId,
  assetId: optId,
});

// Set when the agent applied a change the assistant proposed: recorded on the event so history shows it.
const assist = z.object({ instruction: z.string().trim().max(2000), edited: z.boolean().default(false), sources: z.array(z.string().max(60)).max(8).default([]) }).optional();

// Reply, note and workaround text. Assistant proposals are at most 6,000 characters and macros 6,000, so 10,000 leaves room to edit.
const actionBody = z.string().min(1).max(10_000);

const action = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("reply"), body: actionBody, assist }),
  z.object({ kind: z.literal("note"), body: actionBody, assist }),
  z.object({ kind: z.literal("workaround"), body: actionBody, assist }),
  z.object({ kind: z.literal("state"), to: z.enum(TICKET_STATES), assist }),
  z.object({ kind: z.literal("priority"), to: z.enum(PRIORITIES), assist }),
  z.object({ kind: z.literal("links"), accountId: optId.transform((v) => v ?? null), contactId: optId.transform((v) => v ?? null), assetId: optId.transform((v) => v ?? null) }),
  z.object({ kind: z.literal("complaint"), to: z.enum(COMPLAINT_STATUSES), rationale: z.string().trim().min(5, "Explain the decision (a sentence is enough)").max(4000) }),
  z.object({ kind: z.literal("impact"), to: z.enum(PATIENT_IMPACTS), rationale: optText(4000) }),
  z.object({
    kind: z.literal("reportability"),
    regime: z.enum(REGIMES),
    to: z.enum([...MDR_DECISIONS, ...IVDR_DECISIONS]),
    rationale: z.string().trim().min(5, "Explain the decision (a sentence is enough)").max(4000),
  }),
  z.object({ kind: z.literal("report_submitted"), regime: z.enum(REGIMES), reference: z.string().trim().min(3, "Enter the report or acknowledgement number").max(80), submittedAt: optDate }),
  z.object({
    kind: z.literal("screening"),
    answers: z.record(z.string(), z.enum(ANSWERS)),
    manualTriggers: z.array(z.string()).default([]),
    note: optText(4000),
  }),
]);

const newAccount = z.object({
  name: z.string().trim().min(1).max(160),
  labType: z.enum(LAB_TYPES),
  tier: z.enum(ACCOUNT_TIERS),
  cliaNumber: z.preprocess(blank, z.string().trim().toUpperCase().regex(/^[0-9A-Z]{10}$/, "CLIA numbers are 10 letters/digits, e.g. 05D0000000").nullish()),
  phone: optText(40),
  city: optText(80),
  region: optText(80),
  notes: optText(2000),
});

const newContact = z.object({
  accountId: z.string().uuid(),
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().toLowerCase().email(),
  phone: optText(40),
  role: z.enum(CONTACT_ROLES),
});

const newAsset = z.object({
  accountId: z.string().uuid(),
  productLine: z.enum(PRODUCT_LINES),
  model: z.string().trim().min(1).max(80),
  serialNumber: z.string().trim().toUpperCase().min(3).max(40),
  udiDi: z.preprocess(blank, z.string().trim().regex(/^[0-9A-Za-z+*/.\- ]{6,40}$/, "UDI-DI looks malformed").nullish()),
  location: optText(120),
  installedAt: optDate,
  warrantyEnd: optDate,
});

type TicketView = NonNullable<Awaited<ReturnType<typeof getTicket>>>;
const toAssistTicket = (t: TicketView): AssistTicket => ({
  number: t.number, subject: t.subject, type: t.type, priority: t.priority, state: t.state, requester: t.requester,
  account: t.account ? { name: t.account.name, tier: t.account.tier } : null,
  contact: t.contact ? { name: t.contact.name, email: t.contact.email, role: t.contact.role } : null,
  asset: t.asset ? { model: t.asset.model, serialNumber: t.asset.serialNumber, productLine: t.asset.productLine, status: t.asset.status } : null,
  assessment: { complaint: t.assessment.complaint, patientImpact: t.assessment.patientImpact },
  events: t.events.map((e) => ({ type: e.type, body: e.body, actor: e.actor, at: e.at.toISOString() })),
});

// Express 5 passes rejected promises to the error handler, so handlers can just throw.
const notFound = (res: Response, what: string) => res.status(404).json({ error: `${what} not found` });

// /health: the process is up. /health?deep=1: the database answers and the latest tables exist.
app.get("/health", async (req, res) => {
  if (req.query.deep === undefined) { res.json({ ok: true }); return; }
  try {
    await prisma.$queryRaw`SELECT 1`;
    await prisma.workOrder.count({ take: 1 });
    res.json({ ok: true, deep: true });
  } catch (e) {
    console.error("Deep health check failed", e);
    res.status(503).json({ ok: false });
  }
});

app.get("/tickets", async (_req, res) => { res.json(await listTickets()); });
app.post("/tickets", async (req, res) => { res.status(201).json({ id: await createTicket(newTicket.parse(req.body), actorOf(req)) }); });
app.get("/tickets/:id", async (req, res) => {
  const t = await getTicket(req.params.id);
  if (!t) { notFound(res, "Ticket"); return; }
  res.json(t);
});
app.post("/tickets/:id/actions", async (req, res) => {
  const a = action.parse(req.body);
  if (a.kind === "reportability" && !(a.regime === "mdr" ? (MDR_DECISIONS as readonly string[]) : (IVDR_DECISIONS as readonly string[])).includes(a.to)) {
    throw new LinkError(`"${a.to}" isn't a valid ${a.regime.toUpperCase()} decision.`);
  }
  await applyAction(req.params.id, a as TicketAction, actorOf(req));
  res.json(await getTicket(req.params.id));
});

app.get("/accounts", async (_req, res) => { res.json(await listAccounts()); });
app.post("/accounts", async (req, res) => { res.status(201).json({ id: await createAccount(newAccount.parse(req.body)) }); });
app.get("/accounts/:id", async (req, res) => {
  const a = await getAccount(req.params.id);
  if (!a) { notFound(res, "Account"); return; }
  res.json(a);
});

app.get("/contacts", async (_req, res) => { res.json(await listContacts()); });
app.post("/contacts", async (req, res) => { res.status(201).json({ id: await createContact(newContact.parse(req.body)) }); });

app.get("/assets", async (_req, res) => { res.json(await listAssets()); });
app.post("/assets", async (req, res) => { res.status(201).json({ id: await createAsset(newAsset.parse(req.body)) }); });
app.get("/assets/:id", async (req, res) => {
  const a = await getAsset(req.params.id);
  if (!a) { notFound(res, "Instrument"); return; }
  res.json(a);
});
app.post("/assets/:id/status", async (req, res) => {
  await setAssetStatus(req.params.id, z.object({ status: z.enum(ASSET_STATUSES) }).parse(req.body).status);
  res.json(await getAsset(req.params.id));
});

app.get("/directory", async (_req, res) => { res.json(await directory()); });

// ─── Dispatch ────────────────────────────────────────────────────────────────

const newTechnician = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().toLowerCase().email(),
  phone: optText(40),
  region: optText(80),
  skills: z.array(z.enum(PRODUCT_LINES)).default([]),
});

const newWorkOrder = z.object({
  summary: z.string().trim().min(3).max(200),
  type: z.enum(WORK_ORDER_TYPES),
  priority: z.preprocess(blank, z.enum(PRIORITIES).nullish()),
  ticketId: optId,
  accountId: optId,
  assetId: optId,
  assist,
});

const woAction = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("status"), to: z.enum(WORK_ORDER_STATUSES) }),
  z.object({ kind: z.literal("assign"), technicianId: optId.transform((v) => v ?? null) }),
  z.object({ kind: z.literal("schedule"), technicianId: z.string().uuid("Pick a technician"), start: z.coerce.date(), end: z.coerce.date() }),
  z.object({ kind: z.literal("note"), body: z.string().trim().min(1).max(4000) }),
  z.object({
    kind: z.literal("complete"),
    resolution: z.string().trim().min(5, "Describe what was done").max(4000),
    possibleComplaint: z.coerce.boolean().default(false),
    offsiteReason: optText(1000),
  }),
  z.object({ kind: z.literal("cancel"), reason: z.string().trim().min(3, "Give a reason").max(1000) }),
]);

app.get("/technicians", async (_req, res) => { res.json(await listTechnicians()); });
app.post("/technicians", async (req, res) => { res.status(201).json({ id: await createTechnician(newTechnician.parse(req.body)) }); });
app.post("/technicians/:id/active", async (req, res) => {
  await setTechnicianActive(req.params.id, z.object({ active: z.boolean() }).parse(req.body).active);
  res.json({ ok: true });
});

app.get("/work-orders", async (req, res) => {
  const q = z.object({ ticketId: optId, assetId: optId, accountId: optId, technicianId: optId }).parse(req.query);
  const where = Object.fromEntries(Object.entries(q).filter(([, v]) => v));
  res.json(await listWorkOrders(where));
});
app.post("/work-orders", async (req, res) => { res.status(201).json({ id: await createWorkOrder(newWorkOrder.parse(req.body), actorOf(req)) }); });
app.get("/work-orders/:id", async (req, res) => {
  const w = await getWorkOrder(req.params.id);
  if (!w) { notFound(res, "Work order"); return; }
  res.json(w);
});
app.post("/work-orders/:id/actions", async (req, res) => {
  await applyWorkOrderAction(req.params.id, woAction.parse(req.body) as WorkOrderAction, actorOf(req));
  res.json(await getWorkOrder(req.params.id));
});
app.get("/dispatch/board", async (req, res) => {
  const q = z.object({ from: z.coerce.date(), to: z.coerce.date() }).parse(req.query);
  res.json(await board(q.from, q.to));
});

app.get("/reports", async (req, res) => {
  const { days } = z.object({ days: z.coerce.number().int().min(1).max(366).default(30) }).parse(req.query);
  res.json(await report(days));
});

app.get("/settings/sla", async (_req, res) => { res.json(await getSlaSettings()); });
app.put("/settings/sla", readOnlyInDemo, async (req, res) => { res.json(await saveSlaSettings(req.body)); });
// Replaces all data with the synthetic sample set. Requires the exact confirmation word.
app.post("/admin/sample-data", readOnlyInDemo, async (req, res) => {
  z.object({ confirm: z.literal("REPLACE", { errorMap: () => ({ message: 'Type REPLACE to confirm' }) }) }).parse(req.body);
  console.log(`Sample data loaded by ${actorOf(req)}`);
  res.json({ message: await loadSampleData(prisma) });
});

app.get("/settings/macros", async (_req, res) => { res.json(await getMacroSettings()); });
app.put("/settings/macros", readOnlyInDemo, async (req, res) => { res.json(await saveMacroSettings(req.body)); });

// ─── Assistant and product documents ────────────────────────────────────────

const ASSIST_AGENT_NAME = process.env.ASSIST_AGENT_NAME ?? "Xerolab Support";

app.get("/knowledge", (_req, res) => {
  res.json(knowledge().map(({ sections, ...d }) => ({ ...d, sections: sections.map((s) => ({ number: s.number, heading: s.heading })) })));
});
app.get("/knowledge/:id", (req, res) => {
  const doc = knowledge().find((d) => d.id === req.params.id);
  if (!doc) { notFound(res, "Document"); return; }
  res.json(doc);
});

app.post("/assist/command", async (req, res) => {
  const { ticketId, instruction } = z.object({ ticketId: z.string().uuid(), instruction: z.string().trim().min(2, "Say or type an instruction").max(2000) }).parse(req.body);
  const t = await getTicket(ticketId);
  if (!t) { notFound(res, "Ticket"); return; }
  if (!spendAssist(req, res)) return;
  const run = await runAssist(toAssistTicket(t), instruction, {
    createMessage: liveCreateMessage, docs: knowledge(), macros: (await getMacroSettings()).macros, model: ASSIST_MODEL, agentName: ASSIST_AGENT_NAME,
    // The demo's worst case per request is bounded by a smaller loop (docs/DEPLOY.md, "Cost").
    ...(demo ? { maxTurns: DEMO_ASSIST_MAX_TURNS, maxTokens: DEMO_ASSIST_MAX_TOKENS } : {}),
  });
  console.log(`assist/command ticket ${t.number} by ${actorOf(req)}: ${run.turns} turns, ${run.result.proposals.length} proposals, model ${run.result.model}, usage ${JSON.stringify(run.usage)}`);
  res.json(run.result);
});

const callLine = z.object({ speaker: z.enum(["caller", "agent"]), text: z.string().trim().min(1).max(2000) });
app.post("/assist/call", async (req, res) => {
  const { lines } = z.object({ lines: z.array(callLine).min(1).max(400) }).parse(req.body);
  // Checked before spending, so a refused transcript costs nothing.
  if (demo && callTooLongForDemo(lines)) { res.status(400).json({ error: DEMO_CALL_TOO_LONG }); return; }
  if (!spendAssist(req, res)) return;
  const run = await analyzeCall(lines, await directory(), { createMessage: liveCreateMessage, docs: knowledge(), model: ASSIST_MODEL });
  console.log(`assist/call ${lines.length} lines: model ${run.model}, usage ${JSON.stringify(run.usage)}`);
  res.json(run.insight);
});

app.get("/settings/complaint",async (_req, res) => { res.json(await getComplaintSettings()); });
app.put("/settings/complaint", readOnlyInDemo, async (req, res) => { res.json(await saveComplaintSettings(req.body)); });
app.get("/settings/references", async (_req, res) => { res.json(await getReferenceSettings()); });
app.put("/settings/references", readOnlyInDemo, async (req, res) => { res.json(await saveReferenceSettings(req.body)); });

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const invalid = validationMessage(err);
  if (invalid !== null) { res.status(400).json({ error: invalid }); return; }
  if (err instanceof LinkError) { res.status(400).json({ error: err.message }); return; }
  // From express.json(): a body over the size limit (256 kb, 64 kb in the public demo).
  if (typeof err === "object" && err !== null && (err as { type?: unknown }).type === "entity.too.large") { res.status(413).json({ error: "The request is too large." }); return; }
  if (err instanceof AssistantUnavailable) { res.status(503).json({ error: err.message }); return; }
  if (err instanceof CallAssistError) { console.error(err.message, err.model, err.usage); res.status(502).json({ error: err.message }); return; }
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
    const field = String((err.meta?.target as string[] | undefined)?.join(", ") ?? "value");
    res.status(409).json({ error: `That ${field} is already in use.` });
    return;
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025") { res.status(404).json({ error: "Not found" }); return; }
  console.error(err);
  res.status(500).json({ error: "Something went wrong on the server. Check the API log." });
});
