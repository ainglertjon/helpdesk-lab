import { DEFAULT_SLA_SETTINGS, parseSlaSettings, type SlaSettings } from "@helpdesk-lab/shared";
import { prisma } from "./db.js";

/** The one reader of SLA settings. Falls back to the defaults until someone saves. */
export async function getSlaSettings(): Promise<SlaSettings> {
  const row = await prisma.setting.findUnique({ where: { key: "sla" } });
  return row ? parseSlaSettings(row.value) : DEFAULT_SLA_SETTINGS;
}

export async function saveSlaSettings(input: unknown): Promise<SlaSettings> {
  const value = parseSlaSettings(input);
  await prisma.setting.upsert({ where: { key: "sla" }, create: { key: "sla", value: value as object }, update: { value: value as object } });
  return value;
}
