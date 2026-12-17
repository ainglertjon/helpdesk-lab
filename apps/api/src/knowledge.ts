// Loads the product documents in /knowledge once. KNOWLEDGE_DIR overrides the location.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseKnowledgeDoc, type KnowledgeDoc } from "@helpdesk-lab/shared";

// src/ and dist/ both sit two levels below the repo root.
export const DEFAULT_KNOWLEDGE_DIR = fileURLToPath(new URL("../../../knowledge/", import.meta.url));

export function loadKnowledge(dir = process.env.KNOWLEDGE_DIR ?? DEFAULT_KNOWLEDGE_DIR): KnowledgeDoc[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith(".md") && f.toLowerCase() !== "readme.md")
    .sort()
    .map((f) => {
      try { return parseKnowledgeDoc(readFileSync(join(dir, f), "utf8")); }
      catch (e) { throw new Error(`knowledge/${f}: ${(e as Error).message}`); }
    });
}

let cache: KnowledgeDoc[] | null = null;
export const knowledge = () => (cache ??= loadKnowledge());
