// ⓘ button that opens a popup of regulatory references for a field.
// Uses the browser's built-in popover (no JavaScript needed; tap outside or Esc to close).
import type { ReferenceSettings } from "@helpdesk-lab/shared";

export function RefInfo({ field, refs, label, instance }: {
  field: string; refs: ReferenceSettings; label?: string;
  /** Needed only when the same field's popup appears twice on one page. */
  instance?: string;
}) {
  const ids = refs.fields[field] ?? [];
  const items = ids.map((id) => refs.references.find((r) => r.id === id)).filter((r) => r !== undefined);
  if (items.length === 0) return null;
  const popId = `ref-${field.replace(/[^a-zA-Z0-9]/g, "-")}${instance ? `-${instance}` : ""}`;
  return (
    <>
      <button type="button" className="ref-btn" popoverTarget={popId} aria-label={`Regulatory references for ${label ?? field}`} title="Regulatory references">i</button>
      <div id={popId} popover="auto" className="ref-pop">
        <div className="ref-pop-head">
          <b>{label ?? "Regulatory references"}</b>
          <button type="button" className="link" popoverTarget={popId} popoverTargetAction="hide" aria-label="Close">✕</button>
        </div>
        {items.map((r) => (
          <article key={r.id} className="ref-item">
            <div className="ref-cite"><span className={`src src-${r.source.toLowerCase()}`}>{r.source}</span> {r.citation}</div>
            <div className="ref-title">{r.title}</div>
            <p>{r.summary}</p>
            {r.practice ? <p className="ref-practice"><b>In practice:</b> {r.practice}</p> : null}
            <a href={r.url} target="_blank" rel="noopener noreferrer">Official source ↗</a>
          </article>
        ))}
        <p className="ref-note">Summaries are paraphrased reading aids, not regulatory advice. Check the current official text with RA/QA. <a href="/references">All references</a></p>
      </div>
    </>
  );
}
