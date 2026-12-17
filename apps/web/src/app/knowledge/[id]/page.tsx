import Link from "next/link";
import { notFound } from "next/navigation";
import { getKnowledgeDoc } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Minimal Markdown for section bodies: paragraphs, bullet/numbered lists, pipe tables, *italics*. Text only, no HTML. */
function Body({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/);
  const inline = (s: string) => s.split(/(\*[^*]+\*)/g).map((p, i) => (p.startsWith("*") && p.endsWith("*") && p.length > 2 ? <i key={i}>{p.slice(1, -1)}</i> : p));
  return (
    <>
      {blocks.map((b, i) => {
        const rows = b.split("\n");
        if (rows.every((r) => r.trim().startsWith("|"))) {
          const cells = rows.filter((r) => !/^\|[\s|:-]+\|$/.test(r.trim())).map((r) => r.trim().slice(1, -1).split("|").map((c) => c.trim()));
          return (
            <div className="scroll" key={i}><table className="dt">
              <thead><tr>{cells[0]!.map((c, j) => <th key={j}>{c}</th>)}</tr></thead>
              <tbody>{cells.slice(1).map((r, k) => <tr key={k}>{r.map((c, j) => <td key={j}>{inline(c)}</td>)}</tr>)}</tbody>
            </table></div>
          );
        }
        if (rows.every((r) => /^\d+\.\s/.test(r))) return <ol key={i}>{rows.map((r, k) => <li key={k}>{inline(r.replace(/^\d+\.\s/, ""))}</li>)}</ol>;
        if (rows.every((r) => /^-\s/.test(r))) return <ul key={i}>{rows.map((r, k) => <li key={k}>{inline(r.slice(2))}</li>)}</ul>;
        return <p key={i}>{inline(b)}</p>;
      })}
    </>
  );
}

export default async function KnowledgeDocPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const doc = await getKnowledgeDoc(decodeURIComponent(id));
  if (!doc) notFound();
  return (
    <section className="card">
      <div className="page-head">
        <div className="page-title"><div>
          <div className="eyebrow"><Link href="/knowledge">Product documents</Link> · {doc.id} rev {doc.revision} · effective {doc.effective}{doc.audience === "internal" ? " · internal" : ""}</div>
          <h1>{doc.title}</h1>
        </div></div>
      </div>
      <p className="page-meta">Fictional document for Helpdesk Lab. Not for real laboratory use.</p>
      <div className="card-body doc">
        {doc.sections.map((s) => {
          const depth = s.number.split(".").length;
          const H = depth === 1 ? "h2" : "h3";
          return (
            <section key={s.number} id={`s-${s.number}`} className="doc-section">
              <H>{s.number} {s.heading} <a href={`#s-${s.number}`} className="small muted" aria-label={`Link to ${doc.id} §${s.number}`}>{doc.id} §{s.number}</a></H>
              {s.text ? <Body text={s.text} /> : null}
            </section>
          );
        })}
      </div>
    </section>
  );
}
