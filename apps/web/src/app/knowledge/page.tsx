import Link from "next/link";
import { getKnowledgeList } from "@/lib/api";

export const dynamic = "force-dynamic";
export const metadata = { title: "Product documents · Helpdesk Lab" };

export default async function KnowledgePage() {
  const docs = await getKnowledgeList();
  return (
    <section className="card">
      <div className="page-head">
        <div className="page-title"><div><div className="eyebrow">Knowledge</div><h1>Product documents ({docs.length})</h1></div></div>
      </div>
      <p className="page-meta">The documents the assistant searches and cites. All of them are fictional, written for this demo. Edit the files in <code>knowledge/</code>.</p>
      <div className="scroll">
        <table className="dt">
          <thead><tr><th>Document</th><th>Title</th><th>Revision</th><th>Effective</th><th>Audience</th><th>Sections</th></tr></thead>
          <tbody>
            {docs.map((d) => (
              <tr key={d.id}>
                <td><Link href={`/knowledge/${encodeURIComponent(d.id)}`}>{d.id}</Link></td>
                <td>{d.title}</td><td>{d.revision}</td><td>{d.effective}</td>
                <td>{d.audience === "internal" ? <span className="pill s-warn">internal</span> : "customer"}</td>
                <td>{d.sections.length}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
