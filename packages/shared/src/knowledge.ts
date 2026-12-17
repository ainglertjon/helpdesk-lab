// Product documentation for the assistant: parse controlled documents (Markdown with front matter and
// numbered headings) into sections, and search them. Pure functions; the API reads the files from disk.

export interface KnowledgeSection {
  docId: string;
  /** Section number as written in the heading, e.g. "7.2". */
  number: string;
  heading: string;
  text: string;
}

export interface KnowledgeDoc {
  id: string;
  title: string;
  revision: string;
  effective: string;
  products: string[];
  models: string[];
  /** "customer" documents can be quoted to customers; "internal" ones guide agents only. */
  audience: "customer" | "internal";
  sections: KnowledgeSection[];
}

/** How sources are cited everywhere: "AMRC2-OM §7.2". */
export const citeKey = (s: Pick<KnowledgeSection, "docId" | "number">) => `${s.docId} §${s.number}`;

/** Parse "AMRC2-OM §7.2" (also "AMRC2-OM 7.2" or "AMRC2-OM section 7.2") into its parts. */
export function parseCiteKey(key: string): { docId: string; number: string } | null {
  // A separator is required between the id and the number, so "FSN-2026-031" or "AMRC2-OM7.2" are not cite keys.
  const m = /^\s*([A-Z0-9][A-Z0-9-]*[A-Z0-9])(?:\s*§\s*|\s*,?\s*(?:section|sec\.?)\s*|\s+)(\d+(?:\.\d+)*)\s*$/i.exec(key);
  return m ? { docId: m[1]!.toUpperCase(), number: m[2]! } : null;
}

function frontMatterValue(raw: string): string | string[] {
  const v = raw.trim();
  if (v.startsWith("[") && v.endsWith("]")) {
    return v.slice(1, -1).split(",").map((x) => x.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
  }
  return v.replace(/^["']|["']$/g, "");
}

export function parseKnowledgeDoc(markdown: string): KnowledgeDoc {
  const text = markdown.replace(/\r\n/g, "\n");
  const fm = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!fm) throw new Error("Knowledge document has no front matter");
  const meta: Record<string, string | string[]> = {};
  for (const line of fm[1]!.split("\n")) {
    const i = line.indexOf(":");
    if (i > 0) meta[line.slice(0, i).trim()] = frontMatterValue(line.slice(i + 1));
  }
  const str = (k: string) => {
    const v = meta[k];
    if (typeof v !== "string" || !v) throw new Error(`Knowledge document is missing "${k}"`);
    return v;
  };
  const list = (k: string) => (Array.isArray(meta[k]) ? (meta[k] as string[]) : []);
  const id = str("id");
  const audience = str("audience");
  if (audience !== "customer" && audience !== "internal") throw new Error(`${id}: audience must be customer or internal`);

  const sections: KnowledgeSection[] = [];
  let current: KnowledgeSection | null = null;
  for (const line of text.slice(fm[0].length).split("\n")) {
    const h = /^#{2,4}\s+(\d+(?:\.\d+)*)\s+(.+?)\s*$/.exec(line);
    if (h) {
      current = { docId: id, number: h[1]!, heading: h[2]!, text: "" };
      sections.push(current);
    } else if (current) {
      current.text += `${line}\n`;
    }
  }
  for (const s of sections) s.text = s.text.trim();
  return {
    id, title: str("title"), revision: str("revision"), effective: str("effective"),
    products: list("products"), models: list("models"), audience: audience as KnowledgeDoc["audience"], sections,
  };
}

export function findSection(docs: KnowledgeDoc[], key: string): { doc: KnowledgeDoc; section: KnowledgeSection } | null {
  const k = parseCiteKey(key);
  if (!k) return null;
  const doc = docs.find((d) => d.id === k.docId);
  const section = doc?.sections.find((s) => s.number === k.number);
  return doc && section ? { doc, section } : null;
}

// ─── Search ─────────────────────────────────────────────────────────────────

const STOP = new Set(
  "a an and are as at be by can do does for from has have how i if in is it its me my of on or our so that the their them then there this to was we what when where which who why will with you your".split(" "),
);

/** Lowercase tokens. Codes like "E-104" and "A-07" also yield their compact form ("e104"). */
export function tokenize(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.toLowerCase().match(/[a-z0-9]+(?:[-.][a-z0-9]+)*/g) ?? []) {
    if (/^[a-z]-?\d{2,3}$/.test(raw)) { out.push(raw.replace("-", "")); continue; }
    for (const part of raw.split(/[-.]/)) {
      if (!part || STOP.has(part)) continue;
      out.push(part.length > 3 && part.endsWith("s") && !part.endsWith("ss") ? part.slice(0, -1) : part);
    }
  }
  return out;
}

export interface SearchHit { key: string; docId: string; number: string; heading: string; title: string; revision: string; audience: KnowledgeDoc["audience"]; score: number; text: string }

/**
 * BM25 over sections (heading counted twice). Documents for the given product line get a boost,
 * so "power loss" on an AST ticket ranks the AST manual above the blood culture manual.
 */
export function searchKnowledge(docs: KnowledgeDoc[], query: string, opts: { productLine?: string | null; limit?: number } = {}): SearchHit[] {
  const q = [...new Set(tokenize(query))];
  if (!q.length) return [];
  const all = docs.flatMap((doc) => doc.sections.filter((s) => s.text).map((s) => ({ doc, s, toks: tokenize(`${s.heading} ${s.heading} ${s.text}`) })));
  const n = all.length;
  const avg = all.reduce((t, x) => t + x.toks.length, 0) / Math.max(n, 1);
  const df = new Map<string, number>();
  for (const x of all) for (const t of new Set(x.toks)) df.set(t, (df.get(t) ?? 0) + 1);
  const k1 = 1.2, b = 0.75;
  const scored = all.map(({ doc, s, toks }) => {
    const tf = new Map<string, number>();
    for (const t of toks) tf.set(t, (tf.get(t) ?? 0) + 1);
    let score = 0;
    for (const t of q) {
      const f = tf.get(t) ?? 0;
      if (!f) continue;
      const idf = Math.log(1 + (n - (df.get(t) ?? 0) + 0.5) / ((df.get(t) ?? 0) + 0.5));
      score += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * toks.length) / avg)));
    }
    if (score > 0 && opts.productLine && doc.products.includes(opts.productLine)) score *= 1.5;
    return { key: citeKey(s), docId: doc.id, number: s.number, heading: s.heading, title: doc.title, revision: doc.revision, audience: doc.audience, score, text: s.text };
  });
  return scored.filter((h) => h.score > 0).sort((x, y) => y.score - x.score).slice(0, opts.limit ?? 5);
}
