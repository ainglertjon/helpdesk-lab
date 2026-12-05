// One validator for SLA settings, used by the API on every save.
import { z } from "zod";
import { PRIORITIES, TICKET_STATES, TICKET_TYPES } from "./types.js";
import type { SlaSettings } from "./types.js";

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM, e.g. 09:00");

const metric = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]*$/, "Use lowercase letters, digits and _"),
  label: z.string().min(1),
  start: z.enum(["created", "aware_at"]),
  stop: z.enum(["first_reply", "workaround", "resolved"]),
  targetMinutes: z.number().int().positive(),
  time: z.enum(["business", "wall"]),
  pauseStates: z.array(z.enum(TICKET_STATES)),
  warnAt: z.array(z.number().int().min(1).max(99)),
  cancelIfResolvedFirst: z.boolean().optional(),
});

export const slaSettingsSchema = z.object({
  calendar: z
    .object({
      timeZone: z.string().refine((tz) => {
        try { new Intl.DateTimeFormat("en-US", { timeZone: tz }); return true; } catch { return false; }
      }, "Unknown time zone"),
      workDays: z.array(z.number().int().min(0).max(6)).min(1, "Pick at least one working day"),
      open: hhmm,
      close: hhmm,
      holidays: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")),
    })
    .refine((c) => c.close > c.open, "Close must be after open"),
  policies: z.array(
    z.object({
      id: z.string().min(1),
      name: z.string().min(1),
      match: z.object({ priorities: z.array(z.enum(PRIORITIES)).optional(), types: z.array(z.enum(TICKET_TYPES)).optional() }),
      metrics: z.array(metric),
    }),
  ),
});

export function parseSlaSettings(input: unknown): SlaSettings {
  return slaSettingsSchema.parse(input) as SlaSettings;
}
