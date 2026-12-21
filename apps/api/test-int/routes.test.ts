// Route tests against the real database: what the web app's Apply and Settings actually write.
import { mkdtempSync } from "node:fs";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";

const TOKEN = "integration-test-token";
process.env.DATABASE_URL = inject("databaseUrl");
process.env.API_TOKEN = TOKEN;
delete process.env.PUBLIC_DEMO; // this file tests the normal (non-demo) app
// No credentials: the assistant routes must answer "not set up", never call the API. That includes the SDK's other
// credential sources: an `ant auth login` profile in the config directory, and workload identity federation.
process.env.ANTHROPIC_CONFIG_DIR = mkdtempSync(join(tmpdir(), "no-anthropic-"));
for (const name of [
  "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_PROFILE", "ANTHROPIC_FEDERATION_RULE_ID", "ANTHROPIC_ORGANIZATION_ID",
  "ANTHROPIC_IDENTITY_TOKEN", "ANTHROPIC_IDENTITY_TOKEN_FILE",
]) delete process.env[name];

const { app } = await import("../src/app.js");
const { prisma } = await import("../src/db.js");
const { loadSampleData } = await import("../src/sample-data.js");

let server: Server;
let base = "";

async function call(path: string, init: { method?: string; body?: unknown; auth?: boolean; headers?: Record<string, string> } = {}) {
  const res = await fetch(`${base}${path}`, {
    method: init.method ?? (init.body === undefined ? "GET" : "POST"),
    headers: { "content-type": "application/json", ...(init.auth === false ? {} : { authorization: `Bearer ${TOKEN}` }), ...init.headers },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  return { status: res.status, json: (await res.json().catch(() => null)) as Record<string, unknown> | null };
}

const astTicket = () => prisma.ticket.findFirstOrThrow({ where: { subject: { startsWith: "AST analyzer down" } } });
const events = (ticketId: string) => prisma.ticketEvent.findMany({ where: { ticketId }, orderBy: { at: "asc" } });

beforeAll(async () => {
  await loadSampleData(prisma);
  await prisma.setting.deleteMany();
  server = app.listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  server?.close();
  await prisma.$disconnect();
});

describe("applying assistant proposals", () => {
  it("records a note with the assist mark, one event, nothing else on the ticket changed", async () => {
    const before = await astTicket();
    const n = (await events(before.id)).length;
    const assist = { instruction: "add a note about what we still need", edited: true, sources: ["AMRC2-OM §9"] };
    const r = await call(`/tickets/${before.id}/actions`, { body: { kind: "note", body: "Ask for a service bundle (AMRC2-OM section 9).", assist } });
    expect(r.status).toBe(200);

    const after = await astTicket();
    const { updatedAt: _a, ...restBefore } = before;
    const { updatedAt: _b, ...restAfter } = after;
    expect(restAfter).toEqual(restBefore);
    const evs = await events(before.id);
    expect(evs).toHaveLength(n + 1);
    expect(evs.at(-1)).toMatchObject({ type: "note_added", actor: "agent@example.com", detail: { assist } });
  });

  it("puts the assist mark on a status change and keeps a manual change unmarked", async () => {
    const t = await astTicket();
    await call(`/tickets/${t.id}/actions`, { body: { kind: "state", to: "pending_customer", assist: { instruction: "set pending customer", edited: false, sources: [] } } });
    await call(`/tickets/${t.id}/actions`, { body: { kind: "state", to: "open" } });
    const changes = (await events(t.id)).filter((e) => e.type === "state_changed").slice(-2);
    expect(changes[0]!.detail).toMatchObject({ from: "open", to: "pending_customer", assist: { instruction: "set pending customer" } });
    expect(changes[1]!.detail).toEqual({ from: "pending_customer", to: "open" });
  });

  it("marks a work order created from a proposal, on the work order and on the ticket", async () => {
    const t = await astTicket();
    const assist = { instruction: "set up a field visit", edited: false, sources: ["AMRC2-OM §7.2"] };
    const r = await call("/work-orders", { body: { summary: "E-104 recurring: inspect carousel drive", type: "repair", priority: "urgent", ticketId: t.id, assist } });
    expect(r.status).toBe(201);
    const wo = await prisma.workOrder.findUniqueOrThrow({ where: { id: String(r.json!.id) }, include: { events: true } });
    expect(wo).toMatchObject({ ticketId: t.id, accountId: t.accountId, assetId: t.assetId, status: "new" });
    expect(wo.events.find((e) => e.type === "created")!.detail).toMatchObject({ assist });
    expect((await events(t.id)).at(-1)).toMatchObject({ type: "note_added", detail: { assist } });
  });

  it("stores the section sign as UTF-8", async () => {
    const t = await astTicket();
    await call(`/tickets/${t.id}/actions`, { body: { kind: "note", body: "x", assist: { instruction: "y", edited: false, sources: ["XC-OM §5.1"] } } });
    const last = (await events(t.id)).at(-1)!;
    expect((last.detail as { assist: { sources: string[] } }).assist.sources[0]).toBe("XC-OM §5.1");
  });

  it("drops an assist mark sent with a kind the assistant can't propose", async () => {
    const t = await astTicket();
    // Patient impact isn't a proposal kind; the API's own schema strips unknown fields, so the mark can't ride along.
    await call(`/tickets/${t.id}/actions`, { body: { kind: "impact", to: "none", rationale: "Checked with the lab.", assist: { instruction: "z", edited: false, sources: [] } } });
    const last = (await events(t.id)).at(-1)!;
    expect(last.type).toBe("impact_changed");
    expect(last.detail).not.toHaveProperty("assist");
  });
});

describe("standard responses (macros) setting", () => {
  it("serves the defaults when nothing is saved", async () => {
    const r = await call("/settings/macros");
    expect(r.status).toBe(200);
    expect((r.json!.macros as unknown[]).length).toBe(8);
  });

  it("refuses an unknown placeholder with 400 and the reason, and writes nothing", async () => {
    const r = await call("/settings/macros", { method: "PUT", body: { macros: [{ id: "x_y", title: "Test", body: "Serial {{asset.serial_number}} please" }] } });
    expect(r.status).toBe(400);
    expect(r.json!.error).toMatch(/Unknown placeholder \{\{asset\.serial_number\}\}/);
    expect(await prisma.setting.findUnique({ where: { key: "macros" } })).toBeNull();
  });

  it("saves a valid set and serves it back", async () => {
    const body = { macros: [{ id: "hello", title: "Hello", body: "Hi {{contact.firstName}}, thanks." }] };
    expect((await call("/settings/macros", { method: "PUT", body })).status).toBe(200);
    expect((await call("/settings/macros")).json).toEqual(body);
    expect((await prisma.setting.findUniqueOrThrow({ where: { key: "macros" } })).value).toEqual(body);
  });
});

describe("assistant and knowledge routes", () => {
  it("lists the five product documents and opens one, 404 for an unknown one", async () => {
    const list = await call("/knowledge");
    expect((list.json as unknown as { id: string }[]).map((d) => d.id).sort()).toEqual(["AMRC2-IFU", "AMRC2-OM", "FSN-2026-03", "SUP-HB", "XC-OM"]);
    expect((await call("/knowledge/AMRC2-OM")).json!.title).toBe("AMRcraft 2 Operator Manual");
    expect((await call("/knowledge/NOPE")).status).toBe(404);
  });

  it("says the assistant isn't set up when there's no API key, without changing the ticket", async () => {
    const t = await astTicket();
    const n = (await events(t.id)).length;
    const r = await call("/assist/command", { body: { ticketId: t.id, instruction: "what does E-104 mean?" } });
    expect(r).toEqual({ status: 503, json: { error: "The assistant isn't set up: set ANTHROPIC_API_KEY on the API service." } });
    expect((await events(t.id)).length).toBe(n);
    const c = await call("/assist/call", { body: { lines: [{ speaker: "caller", text: "Our AMRcraft shows E-104" }] } });
    expect(c.status).toBe(503);
  });

  it("validates assistant requests before anything else", async () => {
    const t = await astTicket();
    expect((await call("/assist/command", { body: { ticketId: t.id, instruction: "" } })).status).toBe(400);
    expect((await call("/assist/command", { body: { ticketId: "00000000-0000-4000-8000-000000000000", instruction: "hello" } })).status).toBe(404);
    expect((await call("/assist/call", { body: { lines: [] } })).status).toBe(400);
    expect((await call("/assist/call", { body: { lines: [{ speaker: "robot", text: "hi" }] } })).status).toBe(400);
  });

  it("requires the API token on every new route", async () => {
    for (const [path, body] of [["/knowledge", undefined], ["/settings/macros", undefined], ["/assist/command", { ticketId: "x", instruction: "y" }], ["/assist/call", { lines: [] }]] as const) {
      expect((await call(path, { body, auth: false })).status, path).toBe(401);
    }
  });
});

describe("web app in public demo mode, API not (mismatched PUBLIC_DEMO)", () => {
  const demoWeb = { "x-public-demo": "1" };

  it("refuses every call from a demo web app with 503 and how to fix it, and writes nothing", async () => {
    const t = await astTicket();
    const n = (await events(t.id)).length;
    const write = await call(`/tickets/${t.id}/actions`, { body: { kind: "note", body: "From an open site." }, headers: demoWeb });
    expect(write.status).toBe(503);
    expect(write.json?.error).toBe("The web app runs as a public demo, but the API doesn't: set PUBLIC_DEMO=1 on the api service.");
    expect((await events(t.id)).length).toBe(n);
    expect((await call("/tickets", { headers: demoWeb })).status).toBe(503);
    const settings = async () => (await prisma.setting.findMany({ orderBy: { key: "asc" } })).map((s) => [s.key, s.value]);
    const before = await settings();
    expect((await call("/settings/macros", { method: "PUT", body: { macros: [] }, headers: demoWeb })).status).toBe(503);
    expect(await settings()).toEqual(before);
    // Not exempt: the web's /healthz?deep=1 goes through here and reports the misconfiguration.
    expect((await call("/health?deep=1", { headers: demoWeb })).status).toBe(503);
  });

  it("still checks the API token first", async () => {
    expect((await call("/tickets", { auth: false, headers: demoWeb })).status).toBe(401);
  });

  it("works as before without the header (or with any other value)", async () => {
    expect((await call("/tickets")).status).toBe(200);
    expect((await call("/tickets", { headers: { "x-public-demo": "0" } })).status).toBe(200);
    expect((await call("/health?deep=1")).status).toBe(200);
  });

  it("caps reply, note and workaround text at 10,000 characters", async () => {
    const t = await astTicket();
    const n = (await events(t.id)).length;
    const long = await call(`/tickets/${t.id}/actions`, { body: { kind: "note", body: "x".repeat(10_001) } });
    expect(long.status).toBe(400);
    expect((await events(t.id)).length).toBe(n);
    expect((await call(`/tickets/${t.id}/actions`, { body: { kind: "note", body: "x".repeat(10_000) } })).status).toBe(200);
  });
});
