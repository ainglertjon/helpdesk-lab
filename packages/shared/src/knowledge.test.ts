import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { citeKey, findSection, parseCiteKey, parseKnowledgeDoc, searchKnowledge, tokenize } from "./knowledge.js";

const dir = fileURLToPath(new URL("../../../knowledge/", import.meta.url));
const docs = readdirSync(dir).filter((f) => f.endsWith(".md") && f !== "README.md").map((f) => parseKnowledgeDoc(readFileSync(join(dir, f), "utf8")));
const top = (q: string, productLine?: string) => searchKnowledge(docs, q, { productLine })[0]?.key;

describe("parseKnowledgeDoc", () => {
  it("reads every document in /knowledge with front matter and numbered sections", () => {
    expect(docs.map((d) => d.id).sort()).toEqual(["AMRC2-IFU", "AMRC2-OM", "FSN-2026-03", "SUP-HB", "XC-OM"]);
    for (const d of docs) {
      expect(d.revision).toMatch(/^[A-Z]$/);
      expect(d.sections.length).toBeGreaterThan(3);
      expect(new Set(d.sections.map((s) => s.number)).size).toBe(d.sections.length); // numbers are unique
    }
  });

  it("keeps subsection text with its own heading", () => {
    const s = findSection(docs, "AMRC2-OM §7.2")!.section;
    expect(s.heading).toBe("E-104 Carousel home position not found");
    expect(s.text).toContain("three times within 24 hours");
    expect(s.text).not.toContain("E-110"); // the next subsection is separate
  });

  it("rejects documents without front matter or with a bad audience", () => {
    expect(() => parseKnowledgeDoc("## 1 Intro\ntext")).toThrow(/front matter/);
    expect(() => parseKnowledgeDoc("---\nid: X\ntitle: T\nrevision: A\neffective: 2026-01-01\naudience: public\n---\n")).toThrow(/audience/);
  });
});

describe("cite keys", () => {
  it("round-trips and accepts spoken-style variants", () => {
    expect(citeKey({ docId: "AMRC2-OM", number: "7.2" })).toBe("AMRC2-OM §7.2");
    expect(parseCiteKey("AMRC2-OM §7.2")).toEqual({ docId: "AMRC2-OM", number: "7.2" });
    expect(parseCiteKey("amrc2-om section 6")).toEqual({ docId: "AMRC2-OM", number: "6" });
    expect(parseCiteKey("the manual")).toBeNull();
    expect(parseCiteKey("AMRC2-OM 7.2")).toEqual({ docId: "AMRC2-OM", number: "7.2" });
    expect(parseCiteKey("AMRC2-OM, section 6")).toEqual({ docId: "AMRC2-OM", number: "6" });
    expect(parseCiteKey("SUP-HB sec. 3")).toEqual({ docId: "SUP-HB", number: "3" });
  });

  it("does not split a document id into an id and a section number", () => {
    expect(parseCiteKey("FSN-2026-031")).toBeNull();
    expect(parseCiteKey("FSN-2026-03")).toBeNull();
    expect(parseCiteKey("AMRC2-OM7.2")).toBeNull();
  });

  it("finds nothing for sections that don't exist", () => {
    expect(findSection(docs, "AMRC2-OM §99")).toBeNull();
    expect(findSection(docs, "NOPE §1")).toBeNull();
  });
});

describe("searchKnowledge", () => {
  it("normalizes error codes however they are written", () => {
    expect(tokenize("E-104")).toEqual(["e104"]);
    expect(tokenize("e104")).toEqual(["e104"]);
    expect(top("E-104")).toBe("AMRC2-OM §7.2");
    expect(top("error e104 carousel")).toBe("AMRC2-OM §7.2");
  });

  // Each row: a question an agent or caller would ask → the section that answers it.
  it.each([
    ["power outage what happens to panels", "id_ast", "AMRC2-OM §6"],
    ["optics reference check failed", "id_ast", "AMRC2-OM §7.4"],
    ["export monthly QC summary report", "id_ast", "AMRC2-OM §5.1"],
    ["QC result out of range what to do with patient results", "id_ast", "AMRC2-IFU §4.3"],
    ["piperacillin tazobactam false susceptible firmware", "id_ast", "FSN-2026-03 §2"],
    ["LIS connection lost results queue", "id_ast", "AMRC2-OM §7.7"],
    ["late positive time to detection", "blood_culture", "XC-OM §4"],
    ["add expansion module to XC-240", "blood_culture", "XC-OM §6"],
    ["inoculum density McFarland", "id_ast", "AMRC2-OM §7.6"],
  ])("%s → %s", (q, line, key) => {
    expect(searchKnowledge(docs, q, { productLine: line, limit: 3 }).map((h) => h.key)).toContain(key);
  });

  it("prefers the ticket's product line when both manuals match", () => {
    expect(top("power loss", "id_ast")).toBe("AMRC2-OM §6");
    expect(top("power loss bottle status", "blood_culture")).toBe("XC-OM §5.3");
  });

  it("returns nothing for empty or stop-word-only queries", () => {
    expect(searchKnowledge(docs, "")).toEqual([]);
    expect(searchKnowledge(docs, "what is the")).toEqual([]);
  });
});
