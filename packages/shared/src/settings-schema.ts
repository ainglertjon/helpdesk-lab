// Validators for settings stored in the database, used by the API on every read and save.
import { z } from "zod";
import { ACCOUNT_TIERS, COMPLAINT_STATUSES, IVDR_DECISIONS, MDR_DECISIONS, PATIENT_IMPACTS, PRIORITIES, PRODUCT_LINES, TICKET_STATES, TICKET_TYPES } from "./types.js";
import type { ReferenceSettings, SlaSettings } from "./types.js";
import type { ComplaintSettings } from "./complaint.js";
import { MACRO_PLACEHOLDER_RE, MACRO_PLACEHOLDERS, type MacroSettings } from "./macros.js";

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM, e.g. 09:00");

const metric = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]*$/, "Use lowercase letters, digits and _"),
  label: z.string().min(1),
  start: z.enum(["created", "aware_at"]),
  stop: z.enum(["first_reply", "workaround", "resolved", "complaint_decided", "reportability_decided", "mdr_submitted", "ivdr_submitted", "on_site", "completed"]),
  targetMinutes: z.number().int().positive(),
  time: z.enum(["business", "wall"]),
  // Ticket states, or work order statuses for work order policies.
  pauseStates: z.array(z.string()),
  warnAt: z.array(z.number().int().min(1).max(99)),
  cancelIfResolvedFirst: z.boolean().optional(),
});

const policy = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  match: z.object({
    priorities: z.array(z.enum(PRIORITIES)).optional(),
    types: z.array(z.enum(TICKET_TYPES)).optional(),
    tiers: z.array(z.enum(ACCOUNT_TIERS)).optional(),
    assessment: z.object({
      complaint: z.array(z.enum(COMPLAINT_STATUSES)).optional(),
      mdr: z.array(z.enum(MDR_DECISIONS)).optional(),
      ivdr: z.array(z.enum(IVDR_DECISIONS)).optional(),
    }).optional(),
  }),
  metrics: z.array(metric),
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
  policies: z.array(policy).superRefine((ps, ctx) => {
    const states = new Set<string>(TICKET_STATES);
    ps.forEach((p, i) => p.metrics.forEach((m, j) => m.pauseStates.forEach((s) => {
      if (!states.has(s)) ctx.addIssue({ code: "custom", path: [i, "metrics", j, "pauseStates"], message: `Unknown ticket state "${s}"` });
    })));
  }),
  workOrderPolicies: z.array(policy).optional(),
});

export function parseSlaSettings(input: unknown): SlaSettings {
  return slaSettingsSchema.parse(input) as SlaSettings;
}

export const referenceSettingsSchema = z
  .object({
    references: z.array(
      z.object({
        id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/, "Use lowercase letters, digits and -"),
        source: z.string().min(1),
        citation: z.string().min(1),
        title: z.string().min(1),
        summary: z.string().min(1).max(1200),
        practice: z.string().max(800).optional(),
        url: z.string().url().refine((u) => u.startsWith("https://"), "Use an https:// link"),
      }),
    ),
    fields: z.record(z.string(), z.array(z.string())),
  })
  .superRefine((s, ctx) => {
    const ids = new Set<string>();
    for (const r of s.references) {
      if (ids.has(r.id)) ctx.addIssue({ code: "custom", message: `Duplicate reference id "${r.id}"` });
      ids.add(r.id);
    }
    for (const [field, refs] of Object.entries(s.fields)) {
      for (const id of refs) if (!ids.has(id)) ctx.addIssue({ code: "custom", path: ["fields", field], message: `Unknown reference id "${id}"` });
    }
  });

export function parseReferenceSettings(input: unknown): ReferenceSettings {
  return referenceSettingsSchema.parse(input) as ReferenceSettings;
}

const id = z.string().regex(/^[a-z][a-z0-9_]*$/, "Use lowercase letters, digits and _");

export const complaintSettingsSchema = z
  .object({
    questions: z.array(z.object({ id, text: z.string().min(5).max(400), help: z.string().max(600).optional() })).min(1),
    complaintWhen: z.array(z.array(id)),
    notComplaintWhen: z.array(z.array(id)),
    triggers: z.array(z.object({
      id, label: z.string().min(3).max(200), help: z.string().max(600).optional(),
      kind: z.enum(["manual", "impact", "repeat"]),
      impacts: z.array(z.enum(PATIENT_IMPACTS)).optional(),
      windowDays: z.number().int().min(1).max(3650).optional(),
    })),
    overrideMinChars: z.number().int().min(5).max(2000),
  })
  .superRefine((s, ctx) => {
    const qs = new Set(s.questions.map((q) => q.id));
    for (const [name, groups] of [["complaintWhen", s.complaintWhen], ["notComplaintWhen", s.notComplaintWhen]] as const) {
      groups.flat().forEach((q) => { if (!qs.has(q)) ctx.addIssue({ code: "custom", path: [name], message: `Unknown question id "${q}"` }); });
    }
    s.triggers.forEach((t, i) => {
      if (t.kind === "impact" && !t.impacts?.length) ctx.addIssue({ code: "custom", path: ["triggers", i, "impacts"], message: "Impact triggers need at least one patient impact" });
    });
  });

export function parseComplaintSettings(input: unknown): ComplaintSettings {
  return complaintSettingsSchema.parse(input) as ComplaintSettings;
}

export const macroSettingsSchema = z
  .object({
    macros: z.array(z.object({
      id,
      title: z.string().trim().min(3).max(120),
      productLines: z.array(z.enum(PRODUCT_LINES)).optional(),
      body: z.string().min(10).max(6000),
    })),
  })
  .superRefine((s, ctx) => {
    const seen = new Set<string>();
    const known = new Set<string>(MACRO_PLACEHOLDERS);
    s.macros.forEach((m, i) => {
      if (seen.has(m.id)) ctx.addIssue({ code: "custom", path: ["macros", i, "id"], message: `Duplicate macro id "${m.id}"` });
      seen.add(m.id);
      for (const [, name] of m.body.matchAll(new RegExp(MACRO_PLACEHOLDER_RE))) {
        if (!known.has(name!)) ctx.addIssue({ code: "custom", path: ["macros", i, "body"], message: `Unknown placeholder {{${name}}}. Use one of: ${MACRO_PLACEHOLDERS.join(", ")}` });
      }
      if (/\{\{|\}\}/.test(m.body.replace(new RegExp(MACRO_PLACEHOLDER_RE), ""))) {
        ctx.addIssue({ code: "custom", path: ["macros", i, "body"], message: "Unmatched {{ or }}. Placeholders are written {{name}}." });
      }
    });
  });

export function parseMacroSettings(input: unknown): MacroSettings {
  return macroSettingsSchema.parse(input) as MacroSettings;
}
