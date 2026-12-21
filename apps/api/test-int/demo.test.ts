// The public demo (PUBLIC_DEMO=1) against the real database: settings are read-only, tickets still work,
// and the assistant routes are limited per visitor. Vitest gives each test file its own module registry,
// so this app instance is the demo one and routes.test.ts keeps the normal one.
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, inject, it } from "vitest";

const TOKEN = "integration-test-token";
process.env.DATABASE_URL = inject("databaseUrl");
process.env.API_TOKEN = TOKEN;
process.env.PUBLIC_DEMO = "1";
process.env.DEMO_ASSIST_PER_VISITOR_HOUR = "2";
process.env.DEMO_ASSIST_PER_DAY = "3";
// No credentials: an allowed assistant request answers 503 "not set up"; it never calls the API.
delete process.env.ANTHROPIC_API_KEY;
delete process.env.ANTHROPIC_AUTH_TOKEN;

const { app } = await import("../src/app.js");
const { prisma } = await import("../src/db.js");
const { loadSampleData } = await import("../src/sample-data.js");

let server: Server;
let base = "";

async function call(path: string, init: { method?: string; body?: unknown; auth?: boolean; visitor?: string } = {}) {
  const res = await fetch(`${base}${path}`, {
    method: init.method ?? (init.body === undefined ? "GET" : "POST"),
    headers: {
      "content-type": "application/json",
      ...(init.auth === false ? {} : { authorization: `Bearer ${TOKEN}` }),
      ...(init.visitor ? { "x-visitor": init.visitor } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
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
