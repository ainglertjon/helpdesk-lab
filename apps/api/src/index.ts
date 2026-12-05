import { timingSafeEqual } from "node:crypto";
import express, { type NextFunction, type Request, type Response } from "express";
import { z, ZodError } from "zod";
import { PRIORITIES, TICKET_STATES, TICKET_TYPES } from "@helpdesk-lab/shared";
import { applyAction, createTicket, getTicket, listTickets, type TicketAction } from "./tickets.js";
import { getSlaSettings, saveSlaSettings } from "./settings.js";

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "256kb" }));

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

// No sign-in yet: every change is recorded as this actor. Swap in real auth when you need it.
const actorOf = (req: Request) => req.header("x-actor") ?? "agent@example.com";

const newTicket = z.object({
  subject: z.string().min(1).max(200),
  requester: z.string().email(),
  type: z.enum(TICKET_TYPES),
  priority: z.enum(PRIORITIES),
  awareAt: z.coerce.date().nullish(),
});

const action = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("reply"), body: z.string().min(1) }),
  z.object({ kind: z.literal("note"), body: z.string().min(1) }),
  z.object({ kind: z.literal("workaround"), body: z.string().min(1) }),
  z.object({ kind: z.literal("state"), to: z.enum(TICKET_STATES) }),
  z.object({ kind: z.literal("priority"), to: z.enum(PRIORITIES) }),
]);

app.get("/health", (_req, res) => { res.json({ ok: true }); });

app.get("/tickets", async (_req, res) => { res.json(await listTickets()); });

app.post("/tickets", async (req, res) => {
  const id = await createTicket(newTicket.parse(req.body), actorOf(req));
  res.status(201).json({ id });
});

app.get("/tickets/:id", async (req, res) => {
  const t = await getTicket(req.params.id);
  if (!t) { res.status(404).json({ error: "Ticket not found" }); return; }
  res.json(t);
});

app.post("/tickets/:id/actions", async (req, res) => {
  await applyAction(req.params.id, action.parse(req.body) as TicketAction, actorOf(req));
  res.json(await getTicket(req.params.id));
});

app.get("/settings/sla", async (_req, res) => { res.json(await getSlaSettings()); });
app.put("/settings/sla", async (req, res) => { res.json(await saveSlaSettings(req.body)); });

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof ZodError) {
    res.status(400).json({ error: err.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ") });
    return;
  }
  console.error(err);
  res.status(500).json({ error: "Something went wrong on the server. Check the API log." });
});

// Hosts like Railway set PORT; locally API_PORT (from .env) or 4100.
const port = Number(process.env.PORT ?? process.env.API_PORT ?? 4100);
app.listen(port, () => console.log(`API listening on port ${port}`));
