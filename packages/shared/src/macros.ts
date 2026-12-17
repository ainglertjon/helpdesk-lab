// Standard responses ("macros"). Stored in the Setting table under "macros" and edited in Settings.
// Bodies use {{placeholders}} that are filled from the ticket; anything that can't be filled is reported.
import type { ProductLine } from "./types.js";

export interface Macro {
  id: string;
  title: string;
  /** Empty or missing = any product. */
  productLines?: ProductLine[];
  body: string;
}

export interface MacroSettings { macros: Macro[] }

export const MACRO_PLACEHOLDERS = [
  "contact.firstName", "contact.name", "account.name", "asset.model", "asset.serialNumber", "ticket.number", "ticket.subject", "agent.name",
] as const;
export type MacroPlaceholder = (typeof MACRO_PLACEHOLDERS)[number];
export type MacroContext = Partial<Record<MacroPlaceholder, string | null>>;

/**
 * A {{placeholder}} with any name inside, so the schema can reject names that aren't placeholders
 * (e.g. {{asset.serial_number}}) instead of leaving them unfilled. Global: use with replace, or copy for matchAll.
 */
export const MACRO_PLACEHOLDER_RE = /\{\{\s*([^{}]*?)\s*\}\}/g;

/** Fill {{placeholders}}. Unknown or empty ones stay visible as [placeholder] and are listed in `missing`. */
export function fillMacro(body: string, ctx: MacroContext): { text: string; missing: string[] } {
  const missing = new Set<string>();
  const text = body.replace(MACRO_PLACEHOLDER_RE, (_m, name: string) => {
    const v = Object.hasOwn(ctx, name) ? (ctx as Record<string, string | null | undefined>)[name] : undefined;
    if (v) return v;
    missing.add(name);
    return `[${name}]`;
  });
  return { text, missing: [...missing] };
}

export const DEFAULT_MACRO_SETTINGS: MacroSettings = {
  macros: [
    {
      id: "instrument_down_ack",
      title: "Instrument down: acknowledgement",
      body: "Hi {{contact.firstName}},\n\nThanks for letting us know that your {{asset.model}} (serial {{asset.serialNumber}}) is down. I've opened ticket {{ticket.number}} and I'm working on it now.\n\nSo we can move quickly, please reply with the error code on the screen, when it started and what the instrument was doing at the time. If any patient results may have been affected, please tell us that too.\n\n{{agent.name}}\nTarnwell Technical Support",
    },
    {
      id: "request_service_bundle",
      title: "Request a service bundle (AST-Prime 2)",
      productLines: ["id_ast"],
      body: "Hi {{contact.firstName}},\n\nCould you export a service bundle from the {{asset.model}} and send it to us? On the instrument go to Menu > Maintenance > Diagnostics > Export service bundle and save it to a USB drive, then attach the file to a reply to this email (Operator Manual ASTP2-OM, section 9).\n\n{{agent.name}}\nTarnwell Technical Support",
    },
    {
      id: "request_bc_log",
      title: "Request a log export (BC-240 / BC-480)",
      productLines: ["blood_culture"],
      body: "Hi {{contact.firstName}},\n\nCould you export the instrument log and the bottle's growth curve and send them to us?\n1. Log: Settings > Service > Export log.\n2. Growth curve: Bottle > Details > Export curve.\n(Operator Manual BC-OM, sections 4 and 8.)\n\n{{agent.name}}\nTarnwell Technical Support",
    },
    {
      id: "power_loss_recovery",
      title: "After a power loss (AST-Prime 2)",
      productLines: ["id_ast"],
      body: "Hi {{contact.firstName}},\n\nAfter a power loss the AST-Prime 2 restarts and homes the carousel. A few things to check (Operator Manual ASTP2-OM, section 6):\n1. Panels whose incubation was interrupted for more than 30 minutes are marked \"Invalid - incubation interrupted\". Please discard these and retest from a fresh subculture.\n2. Panels interrupted for 30 minutes or less continue automatically.\n3. Before loading new panels, check the incubation temperature reads 35 ± 1 °C.\n\nIf the screen shows E-104, please tell me and I'll walk you through it.\n\n{{agent.name}}\nTarnwell Technical Support",
    },
    {
      id: "qc_out_of_range",
      title: "QC out of range",
      productLines: ["id_ast"],
      body: "Hi {{contact.firstName}},\n\nThanks for flagging the QC result. Until we find the cause, please hold patient results for the affected antimicrobial obtained since the last acceptable QC, and repeat the QC with a fresh subculture (Instructions for Use ASTP2-IFU, section 4.3).\n\nCould you send the QC strain, the drug, the result you got and the panel lot number?\n\n{{agent.name}}\nTarnwell Technical Support",
    },
    {
      id: "fsn_2026_03",
      title: "Field Safety Notice FSN-2026-03 follow-up",
      productLines: ["id_ast"],
      body: "Hi {{contact.firstName}},\n\nThis may relate to Field Safety Notice FSN-2026-03, which affects piperacillin-tazobactam results for E. coli and K. pneumoniae on firmware 4.1.0 to 4.1.3 with Gram-negative panels GN-14 and GN-15. Could you check the firmware version under Menu > About and let me know?\n\nUntil firmware 4.2.0 or later is installed, the notice asks labs to confirm susceptible piperacillin-tazobactam results with an MIC of 8 or 16 µg/mL by another method. We can schedule the firmware update for {{asset.serialNumber}}. The notice also asks labs to review with their laboratory director whether previously reported results need follow-up, and to return the acknowledgement form within 10 days (Field Safety Notice FSN-2026-03, sections 1 and 4).\n\n{{agent.name}}\nTarnwell Technical Support",
    },
    {
      id: "sales_handoff",
      title: "Quote or upgrade request: hand off to sales",
      body: "Hi {{contact.firstName}},\n\nThanks for your request. I've passed it to the sales representative for {{account.name}}, who will contact you with a quote.\n\n{{agent.name}}\nTarnwell Technical Support",
    },
    {
      id: "resolved_close",
      title: "Resolved: closing note",
      body: "Hi {{contact.firstName}},\n\nI'm glad that's sorted. I'll mark ticket {{ticket.number}} as resolved. If the problem comes back, just reply to this email and we'll pick it up again.\n\n{{agent.name}}\nTarnwell Technical Support",
    },
  ],
};
