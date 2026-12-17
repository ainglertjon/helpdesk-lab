import {
  DEFAULT_COMPLAINT_SETTINGS, DEFAULT_MACRO_SETTINGS, DEFAULT_REFERENCE_SETTINGS, DEFAULT_SLA_SETTINGS, parseComplaintSettings, parseMacroSettings, parseReferenceSettings, parseSlaSettings,
  type ComplaintSettings, type MacroSettings, type ReferenceSettings, type SlaSettings,
} from "@helpdesk-lab/shared";
import { prisma } from "./db.js";

/** Settings live in the Setting table, one JSON document per key, validated on every read and write. */
async function read<T>(key: string, fallback: T, parse: (v: unknown) => T): Promise<T> {
  const row = await prisma.setting.findUnique({ where: { key } });
  return row ? parse(row.value) : fallback;
}

async function write<T>(key: string, input: unknown, parse: (v: unknown) => T): Promise<T> {
  const value = parse(input);
  await prisma.setting.upsert({ where: { key }, create: { key, value: value as object }, update: { value: value as object } });
  return value;
}

/** The one reader of SLA settings. Falls back to the defaults until someone saves. */
export const getSlaSettings = async (): Promise<SlaSettings> => {
  const s = await read("sla", DEFAULT_SLA_SETTINGS, parseSlaSettings);
  // Settings saved before field service existed have no work order policies: use the defaults for those.
  return s.workOrderPolicies ? s : { ...s, workOrderPolicies: DEFAULT_SLA_SETTINGS.workOrderPolicies };
};
export const saveSlaSettings = (input: unknown) => write("sla", input, parseSlaSettings);

export const getComplaintSettings = (): Promise<ComplaintSettings> => read("complaint", DEFAULT_COMPLAINT_SETTINGS, parseComplaintSettings);
export const saveComplaintSettings = (input: unknown) => write("complaint", input, parseComplaintSettings);

export const getMacroSettings = (): Promise<MacroSettings> => read("macros", DEFAULT_MACRO_SETTINGS, parseMacroSettings);
export const saveMacroSettings = (input: unknown) => write("macros", input, parseMacroSettings);

export const getReferenceSettings =(): Promise<ReferenceSettings> => read("references", DEFAULT_REFERENCE_SETTINGS, parseReferenceSettings);
export const saveReferenceSettings = (input: unknown) => write("references", input, parseReferenceSettings);
