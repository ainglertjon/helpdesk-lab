// Local seed: resets SLA settings to the defaults and loads the synthetic sample data.
// Safe to rerun locally. Refuses non-local databases unless --force (it deletes everything).
import { PrismaClient } from "@prisma/client";
import { DEFAULT_SLA_SETTINGS } from "@helpdesk-lab/shared";
import { loadSampleData } from "../apps/api/src/sample-data.js";

const prisma = new PrismaClient();

async function main() {
  const host = new URL(process.env.DATABASE_URL ?? "postgresql://localhost").hostname;
  if (!["localhost", "127.0.0.1", "::1"].includes(host) && !process.argv.includes("--force")) {
    throw new Error(`Seeding deletes all data. ${host} isn't local; rerun with --force if you really mean it.`);
  }
  await prisma.setting.upsert({ where: { key: "sla" }, create: { key: "sla", value: DEFAULT_SLA_SETTINGS as object }, update: { value: DEFAULT_SLA_SETTINGS as object } });
  console.log(await loadSampleData(prisma));
}

main().finally(() => prisma.$disconnect());