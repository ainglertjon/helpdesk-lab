import { describe, expect, it } from "vitest";
import { containsQuote, lintCustomerText, proposalSchema, quoteInTranscript } from "./assist.js";
import { DEFAULT_MACRO_SETTINGS, fillMacro } from "./macros.js";
import { parseMacroSettings } from "./settings-schema.js";

describe("proposalSchema", () => {
  it("accepts the six proposal kinds", () => {
    for (const p of [
      { kind: "reply", body: "Hi", sources: ["ASTP2-OM §6"] },
      { kind: "note", body: "Checked" },
      { kind: "workaround", body: "Use the backup analyzer" },
      { kind: "state", to: "pending_customer" },
      { kind: "priority", to: "urgent", reason: "Instrument down" },
      { kind: "work_order", summary: "Replace carousel drive", type: "repair", priority: "high" },
    ]) expect(proposalSchema.safeParse(p).success).toBe(true);
  });

  it("has no shape for complaint or reportability decisions", () => {
    expect(proposalSchema.safeParse({ kind: "complaint", to: "not_complaint", rationale: "x" }).success).toBe(false);
    expect(proposalSchema.safeParse({ kind: "reportability", regime: "mdr", to: "not_reportable" }).success).toBe(false);
  });

  it("rejects bad values", () => {
    expect(proposalSchema.safeParse({ kind: "state", to: "done" }).success).toBe(false);
    expect(proposalSchema.safeParse({ kind: "reply", body: "  " }).success).toBe(false);
  });
});

describe("lintCustomerText", () => {
  it.each([
    ["This event is not reportable to the FDA.", /reportable/],
    ["This is a known issue with the analyzer.", /known issue/],
    ["Please remove the rear cover and check the belt.", /covers/],
    ["The root cause was a firmware fault.", /root cause/],
    ["This isn’t reportable.", /reportable/],
    ["It doesn’t need to be reported.", /reportable/],
    ["An MDR isn’t required.", /reportable/],
    ["This would not be considered reportable.", /reportable/],
    ["This should not be reportable.", /reportable/],
    ["We will not report this to the FDA.", /reportable/],
    ["This is a known firmware bug.", /known issue/],
    ["These are known issues.", /known issue/],
    ["Try removing the rear cover.", /covers/],
    ["Take the rear cover off.", /covers/],
    ["This was caused by a worn belt.", /root cause/],
    ["The root cause appears to be a firmware fault.", /root cause/],
  ])("warns on %s", (text, re) => {
    expect(lintCustomerText(text).join(" ")).toMatch(re);
  });

  it("allows naming a published notice and ordinary steps", () => {
    expect(lintCustomerText("This is a known issue described in FSN-2026-03.")).toEqual([]);
    expect(lintCustomerText("Please open the incubation door when the software says it is safe and reseat the panel.")).toEqual([]);
    expect(lintCustomerText("We will report back tomorrow with the results.")).toEqual([]);
    expect(lintCustomerText("An E-104 error can be caused by a power loss.")).toEqual([]);
  });
});

describe("quoteInTranscript", () => {
  const lines = [
    { speaker: "agent" as const, text: "Was the result reported?" },
    { speaker: "caller" as const, text: "Yes — the doctor already changed the antibiotic, honestly." },
  ];
  it("matches caller quotes ignoring case and punctuation", () => {
    expect(quoteInTranscript("the doctor already changed the antibiotic", lines)).toBe(true);
  });
  it("does not accept the agent's words or invented quotes", () => {
    expect(quoteInTranscript("was the result reported", lines)).toBe(false);
    expect(quoteInTranscript("the patient was harmed", lines)).toBe(false);
    expect(quoteInTranscript("yes", lines)).toBe(false); // too short to be evidence
    expect(quoteInTranscript("antibiotic", lines)).toBe(false); // one word is never evidence
  });
  it("matches whole words only", () => {
    expect(containsQuote("I asked the pharmacist", "harm")).toBe(false);
    expect(containsQuote("I asked the pharmacist", "the pharm")).toBe(false);
    expect(containsQuote("I asked the pharmacist", "asked the pharmacist")).toBe(true);
    expect(quoteInTranscript("doctor already change", lines)).toBe(false);
  });
});

describe("macros", () => {
  it("fills placeholders and lists the missing ones", () => {
    const r = fillMacro("Hi {{contact.firstName}}, serial {{asset.serialNumber}}.", { "contact.firstName": "Ana" });
    expect(r.text).toBe("Hi Ana, serial [asset.serialNumber].");
    expect(r.missing).toEqual(["asset.serialNumber"]);
  });

  it("ships defaults that pass their own schema", () => {
    expect(() => parseMacroSettings(DEFAULT_MACRO_SETTINGS)).not.toThrow();
  });

  it("rejects unknown placeholders", () => {
    expect(() => parseMacroSettings({ macros: [{ id: "a_b", title: "Test", body: "Hello {{patient.name}} there" }] })).toThrow(/Unknown placeholder/);
    expect(() => parseMacroSettings({ macros: [{ id: "a_b", title: "Test", body: "Serial {{asset.serial_number}} please" }] })).toThrow(/Unknown placeholder/);
  });

  it("rejects stray braces", () => {
    expect(() => parseMacroSettings({ macros: [{ id: "a_b", title: "Test", body: "Hello {{x there" }] })).toThrow(/Unmatched/);
  });

  it("rejects duplicate ids", () => {
    const dup = { macros: [{ id: "a_b", title: "Test", body: "Hello there me" }, { id: "a_b", title: "Test", body: "Hello there you" }] };
    expect(() => parseMacroSettings(dup)).toThrow(/Duplicate macro id/);
  });

  it("does not fill from inherited properties", () => {
    expect(fillMacro("Hi {{constructor}}.", {}).missing).toEqual(["constructor"]);
  });
});
