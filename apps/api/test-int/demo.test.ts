// The public demo (PUBLIC_DEMO=1) against the real database: settings are read-only, tickets still work,
// and the assistant routes and other writes are limited per visitor. Vitest gives each test file its own module
// registry, so this app instance is the demo one and routes.test.ts keeps the normal one.
import { mkdtempSync } from "node:fs";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";

const TOKEN = "integration-test-token";
process.env.DATABASE_URL = inject("databaseUrl");
process.env.API_TOKEN = TOKEN;
process.env.PUBLIC_DEMO = "1";
process.env.DEMO_ASSIST_PER_VISITOR_HOUR = "2";
process.env.DEMO_ASSIST_PER_DAY = "3";
process.env.DEMO_WRITES_PER_VISITOR_HOUR = "3";
process.env.DEMO_WRITES_PER_DAY = "1000";
// No credentials: an allowed assistant request answers 503 "not set up"; it never calls the API. That includes the
// SDK's other credential sources: an `ant auth login` profile in the config directory, and workload identity federation.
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

// Each call is a new visitor unless the test names one, so the write limit only bites where a test means it to.
let visitors = 0;
async function call(path: string, init: { method?: string; body?: unknown; auth?: boolean; visitor?: string; raw?: string } = {}) {
  const res = await fetch(`${base}${path}`, {
    method: init.method ?? (init.body === undefined && init.raw === undefined ? "GET" : "POST"),
    headers: {
      "content-type": "application/json",
      ...(init.auth === false ? {} : { authorization: `Bearer ${TOKEN}` }),
      "x-public-demo": "1", // as the web app sends it in the demo
      "x-visitor": init.visitor ?? `visitor-${++visitors}`,
    },
    body: init.raw ?? (init.body === undefined ? undefined : JSON.stringify(init.body)),
  });
  return { status: res.status, json: (await res.json().catch(() => null)) as Record<string, unknown> | null };
}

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

describe("public demo: read-only settings", () => {
  const macros = { macros: [{ id: "x", title: "X", body: "Hello {{contact.firstName}}", productLines: [] }] };

  it.each([
    ["PUT", "/settings/macros", macros],
    ["PUT", "/settings/sla", {}],
    ["PUT", "/settings/complaint", {}],
    ["PUT", "/settings/references", {}],
    ["POST", "/admin/sample-data", { confirm: "REPLACE" }],
    // Express matches routes case-insensitively and ignores a trailing slash: the guard is on the route, so these are refused too.
    ["PUT", "/Settings/Macros", macros],
    ["PUT", "/settings/macros/", macros],
    ["POST", "/ADMIN/sample-data", { confirm: "REPLACE" }],
  ])("%s %s → 403, nothing written", async (method, path, body) => {
    // A sample-data reload recreates the same number of tickets with new ids, so compare the ids.
    const ids = async () => (await prisma.ticket.findMany({ select: { id: true }, orderBy: { id: "asc" } })).map((t) => t.id);
    const before = await ids();
    const r = await call(path, { method, body });
    expect(r.status).toBe(403);
    expect(r.json?.error).toMatch(/can't be changed in the public demo/);
    expect(await prisma.setting.count()).toBe(0);
    expect(await ids()).toEqual(before);
  });

  it("still serves settings for reading", async () => {
    expect((await call("/settings/macros")).status).toBe(200);
    expect((await call("/settings/sla")).status).toBe(200);
  });

  it("still requires the API token, before anything else", async () => {
    expect((await call("/settings/macros", { method: "PUT", body: macros, auth: false })).status).toBe(401);
  });

  it("still lets visitors work tickets", async () => {
    const t = await prisma.ticket.findFirstOrThrow();
    const r = await call(`/tickets/${t.id}/actions`, { body: { kind: "note", body: "Visitor note." } });
    expect(r.status).toBe(200);
  });
});

describe("public demo: assistant limits", () => {
  const callBody = { lines: [{ speaker: "caller", text: "Our analyzer shows E-104." }] };

  it("validates before counting: a bad request costs nothing", async () => {
    for (let i = 0; i < 3; i++) expect((await call("/assist/call", { body: { lines: [] }, visitor: "v1" })).status).toBe(400);
  });

  it("allows a visitor the hourly limit, then answers 429 with the reason", async () => {
    expect((await call("/assist/call", { body: callBody, visitor: "v1" })).status).toBe(503); // allowed: "not set up"
    const t = await prisma.ticket.findFirstOrThrow();
    expect((await call("/assist/command", { body: { ticketId: t.id, instruction: "summarize" }, visitor: "v1" })).status).toBe(503);
    const r = await call("/assist/call", { body: callBody, visitor: "v1" });
    expect(r.status).toBe(429);
    expect(r.json?.error).toMatch(/2 assistant requests an hour/);
  });

  it("gives another visitor their own allowance, up to the site's daily cap", async () => {
    expect((await call("/assist/call", { body: callBody, visitor: "v2" })).status).toBe(503); // 3rd of 3 today
    const r = await call("/assist/call", { body: callBody, visitor: "v3" });
    expect(r.status).toBe(429);
    expect(r.json?.error).toMatch(/today's limit/);
  });
});

describe("public demo: call length", () => {
  it("refuses a call over 60 lines or 20,000 characters with 400, before counting it", async () => {
    const line = (text: string) => ({ speaker: "caller", text });
    const tooMany = { lines: Array.from({ length: 61 }, () => line("Hello.")) };
    const tooLong = { lines: Array.from({ length: 11 }, () => line("x".repeat(2000))) };
    for (const body of [tooMany, tooLong, tooMany, tooLong]) {
      const r = await call("/assist/call", { body, visitor: "long-caller" });
      expect(r.status).toBe(400);
      expect(r.json?.error).toBe("The public demo analyzes calls up to 60 lines / 20,000 characters. Clear the call to start again.");
    }
  });
});

describe("public demo: write limits", () => {
  const events = (ticketId: string) => prisma.ticketEvent.count({ where: { ticketId } });

  it("allows a visitor the hourly number of writes, then answers 429 and writes nothing", async () => {
    const t = await prisma.ticket.findFirstOrThrow();
    for (let i = 0; i < 3; i++) {
      expect((await call(`/tickets/${t.id}/actions`, { body: { kind: "note", body: `Note ${i}.` }, visitor: "writer" })).status).toBe(200);
    }
    const n = await events(t.id);
    const r = await call(`/tickets/${t.id}/actions`, { body: { kind: "note", body: "One too many." }, visitor: "writer" });
    expect(r.status).toBe(429);
    expect(r.json?.error).toMatch(/allows 3 changes an hour\. Try again in \d+ minutes?\./);
    expect(await events(t.id)).toBe(n);
    // Any write route counts, not only ticket actions.
    expect((await call("/technicians", { body: { name: "X", email: "x@example.com" }, visitor: "writer" })).status).toBe(429);
  });

  it("doesn't limit reads, or other visitors", async () => {
    const t = await prisma.ticket.findFirstOrThrow();
    for (let i = 0; i < 5; i++) expect((await call(`/tickets/${t.id}`, { visitor: "writer" })).status).toBe(200);
    expect((await call(`/tickets/${t.id}/actions`, { body: { kind: "note", body: "Someone else." }, visitor: "other-writer" })).status).toBe(200);
  });

  it("refuses a note over 10,000 characters", async () => {
    const t = await prisma.ticket.findFirstOrThrow();
    const n = await events(t.id);
    expect((await call(`/tickets/${t.id}/actions`, { body: { kind: "note", body: "x".repeat(10_001) } })).status).toBe(400);
    expect(await events(t.id)).toBe(n);
  });

  it("refuses a body over 64 kb with 413", async () => {
    const t = await prisma.ticket.findFirstOrThrow();
    const r = await call(`/tickets/${t.id}/actions`, { raw: JSON.stringify({ kind: "note", body: "x".repeat(70 * 1024) }) });
    expect(r.status).toBe(413);
  });
});
