import { getReferences } from "@/lib/api";
import { BookIcon } from "@/components/icons";
import { JsonEditor } from "@/components/json-editor";
import { saveReferencesAction } from "@/app/actions";

export const dynamic = "force-dynamic";

export default async function ReferencesPage() {
  const refs = await getReferences();
  // Which fields show each reference.
  const usedBy = new Map<string, string[]>();
  for (const [field, ids] of Object.entries(refs.fields)) for (const id of ids) usedBy.set(id, [...(usedBy.get(id) ?? []), field]);
  const sources = [...new Set(refs.references.map((r) => r.source))];

  return (
    <>
      <section className="card">
        <div className="page-head">
          <div className="page-title">
            <span className="tile tile-ref"><BookIcon /></span>
            <div><div className="eyebrow">Library</div><h1>Regulatory References</h1></div>
          </div>
        </div>
        <p className="page-meta" style={{ margin: 0 }}>
          {refs.references.length} references, shown in the ⓘ popups next to fields. Summaries are paraphrased reading aids, not regulatory
          advice. Verify against the current official text with RA/QA before relying on them.
        </p>
      </section>

      {sources.map((src) => (
        <section key={src} className="card">
          <div className="card-head"><h2><span className={`src src-${src.toLowerCase()}`}>{src}</span></h2></div>
          <div className="ref-list">
            {refs.references.filter((r) => r.source === src).map((r) => (
              <article key={r.id} id={r.id}>
                <div className="ref-cite">{r.citation} <span className="muted" style={{ fontWeight: 400 }}>· {r.title}</span></div>
                <p>{r.summary}</p>
                {r.practice ? <p className="ref-practice small"><b>In practice:</b> {r.practice}</p> : null}
                <div className="small">
                  <a href={r.url} target="_blank" rel="noopener noreferrer">Official source ↗</a>
                  {usedBy.get(r.id)?.length ? <span className="muted"> · Shown on: {usedBy.get(r.id)!.join(", ")}</span> : null}
                </div>
              </article>
            ))}
          </div>
        </section>
      ))}

      <JsonEditor
        title="Edit Reference Library"
        hint="Add or correct references, and choose which fields show them (the “fields” map). Keep summaries in your own words, and don't paste ISO, CLSI or EU text."
        initial={JSON.stringify(refs, null, 2)}
        action={saveReferencesAction}
      />
    </>
  );
}
