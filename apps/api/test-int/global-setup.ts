// Prepares a dedicated test database next to the dev one: created if missing, migrations applied with the
// non-destructive `prisma migrate deploy`. Nothing is dropped here. The tests reload the synthetic sample
// data into this database only, so it refuses anything but a local database whose name ends in "_test".
import { execSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@prisma/client";
import type { GlobalSetupContext } from "vitest/node";

const repoRoot = fileURLToPath(new URL("../../../", import.meta.url));

export default async function setup({ provide }: GlobalSetupContext) {
  // .env when present; otherwise .env.example, whose DATABASE_URL is the docker-compose database (fresh clones, worktrees).
  const envFile = [`${repoRoot}.env`, `${repoRoot}.env.example`].find((f) => existsSync(f));
  if (!process.env.DATABASE_URL && envFile) process.loadEnvFile(envFile);
  const base = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!base) throw new Error("Set DATABASE_URL (or TEST_DATABASE_URL), e.g. by copying .env.example to .env, and run `npm run db:up`.");
  const url = new URL(base);
  if (!["localhost", "127.0.0.1", "::1"].includes(url.hostname)) throw new Error(`Integration tests only run against a local database, not ${url.hostname}.`);
  if (!process.env.TEST_DATABASE_URL) url.pathname = "/helpdesk_test";
  const name = url.pathname.slice(1);
  if (!/^[a-z0-9_]+_test$/.test(name)) throw new Error(`The test database's name must end in "_test" (got "${name}"): the tests replace its data.`);
  const testUrl = url.toString();

  // Create it if missing, connecting to the server's default "postgres" database (no data there is touched).
  const admin = new URL(testUrl);
  admin.pathname = "/postgres";
  const db = new PrismaClient({ datasourceUrl: admin.toString() });
  try {
    const found = await db.$queryRaw<{ n: number }[]>`SELECT 1 AS n FROM pg_database WHERE datname = ${name}`;
    if (!found.length) await db.$executeRawUnsafe(`CREATE DATABASE "${name}"`);
  } catch (e) {
    throw new Error(`Couldn't reach Postgres at ${url.host} (run \`npm run db:up\`): ${(e as Error).message.split("\n").at(-1)}`);
  } finally {
    await db.$disconnect();
  }

  try {
    execSync("npx prisma migrate deploy", { cwd: repoRoot, env: { ...process.env, DATABASE_URL: testUrl }, stdio: "pipe" });
  } catch (e) {
    const out = `${(e as { stdout?: Buffer }).stdout ?? ""}${(e as { stderr?: Buffer }).stderr ?? ""}`;
    throw new Error(`Couldn't apply migrations to ${name}:\n${out.slice(-1500)}`);
  }
  provide("databaseUrl", testUrl);
}

declare module "vitest" {
  export interface ProvidedContext { databaseUrl: string }
}
