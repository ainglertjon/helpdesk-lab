"use client";
// Ticket assistant panel: type or dictate an instruction, review what the assistant proposes, apply or dismiss.
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { lintCustomerText, type AssistResult, type Proposal } from "@helpdesk-lab/shared";
import { applyProposalAction, assistCommandAction } from "@/app/actions";
import { MicButton, speak, stopSpeaking, useDictation } from "@/components/dictation";

const EXAMPLES = [
  "Send the power loss macro and set the ticket to pending customer",
  "What does E-104 mean and what should the lab do?",
  "Draft a reply asking for a service bundle, and add a note that a visit may be needed",
];

const KIND_LABEL: Record<Proposal["kind"], string> = {
  reply: "Reply to requester", note: "Internal note", workaround: "Workaround", state: "Status change", priority: "Priority change", work_order: "Work order",
};

const docLink = (key: string) => {
  const [doc, sec] = key.split(" §");
  return `/knowledge/${encodeURIComponent(doc ?? "")}#s-${sec ?? ""}`;
};

type Item = { proposal: AssistResult["proposals"][number]; status: "open" | "applied" | "dismissed"; text: string; message: string };

export function AssistantPanel({ ticketId }: { ticketId: string }) {
  const [instruction, setInstruction] = useState("");
  const [asked, setAsked] = useState("");
  const [result, setResult] = useState<AssistResult | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState("");
  const [readAloud, setReadAloud] = useState(false);
  const [pending, startTransition] = useTransition();
  const dictation = useDictation({ onFinal: (t) => setInstruction((cur) => (cur ? `${cur} ${t}` : t)) });
  // Stop reading aloud when the panel goes away (navigating to another ticket).
  useEffect(() => () => stopSpeaking(), []);

  function ask(text = instruction) {
    const value = text.trim();
    // One request at a time: a second one would replace the proposals while an apply is in flight.
    if (!value || pending) return;
    dictation.stop();
    stopSpeaking();
    setError("");
    startTransition(async () => {
      const out = await assistCommandAction(ticketId, value);
      if (!out.ok) { setError(out.message); return; }
      setAsked(value);
      setResult(out.result);
      setItems(out.result.proposals.map((p) => ({ proposal: p, status: "open", text: "body" in p ? p.body : "", message: "" })));
      setInstruction("");
      if (readAloud) void speak(out.result.message);
    });
  }

  function apply(i: number) {
    const item = items[i]!;
    const p = item.proposal;
    const edited = "body" in p && item.text !== p.body;
    const proposal = ("body" in p ? { ...p, body: item.text } : p) as Proposal;
    startTransition(async () => {
      const r = await applyProposalAction(ticketId, proposal, { instruction: asked, edited });
      // Patch by identity, not index: the list may have been replaced while this was in flight.
      setItems((cur) => cur.map((x) => (x.proposal === item.proposal ? { ...x, status: r.ok ? "applied" : "open", message: r.message } : x)));
    });
  }

  const setItem = (i: number, patch: Partial<Item>) => setItems((cur) => cur.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  return (
    <section className="card assistant" aria-label="Assistant">
      <div className="card-head">
        <h2>Assistant</h2>
        <label className="small muted" style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <input type="checkbox" checked={readAloud} onChange={(e) => setReadAloud(e.target.checked)} /> Read answers aloud
        </label>
      </div>
      <form className="card-body" onSubmit={(e) => { e.preventDefault(); ask(); }}>
        <label className="sr-only" htmlFor="assist-input">Instruction</label>
        <textarea
          id="assist-input"
          rows={2}
          value={dictation.listening && dictation.interim ? `${instruction} ${dictation.interim}`.trim() : instruction}
          readOnly={dictation.listening}
          onChange={(e) => setInstruction(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); ask(); } }}
          placeholder={`Tell the assistant what to do, e.g. "${EXAMPLES[0]}"`}
        />
        <div className="btn-group" style={{ alignItems: "center", justifyContent: "space-between" }}>
          <MicButton listening={dictation.listening} supported={dictation.supported} onStart={dictation.start} onStop={dictation.stop} />
          <div className="btn-group" style={{ alignItems: "center" }}>
            <span className="small muted">Ctrl+Enter</span>
            <button className="brand" disabled={pending || !instruction.trim()}>{pending ? "Working…" : "Ask"}</button>
          </div>
        </div>
        {dictation.error ? <p className="small msg-bad" role="alert" style={{ margin: 0 }}>{dictation.error}</p> : null}
        {error ? <p className="small msg-bad" role="alert" style={{ margin: 0 }}>{error}</p> : null}
        {!result && !pending ? (
          <div className="chips">{EXAMPLES.map((x) => <button type="button" key={x} className="chip" onClick={() => ask(x)}>{x}</button>)}</div>
        ) : null}
      </form>

      {result ? (
        <div className="card-body assist-result" aria-live="polite">
          <p className="assist-message"><span className="muted small">You asked: “{asked}”</span><br />{result.message}</p>
          {result.flags.map((f, i) => (
            <div key={i} className="assist-flag" role="note">
              <b>Possible complaint.</b> “{f.evidence}” {f.reason} Assess it in the Complaint &amp; Reportability panel; the assistant doesn't make that decision.
            </div>
          ))}
          {items.map((item, i) => {
            const p = item.proposal;
            const warnings = "body" in p && (p.kind === "reply" || p.kind === "workaround") ? lintCustomerText(item.text) : [];
            return (
              <div key={i} className={`proposal ${item.status}`}>
                <div className="proposal-head">
                  <b>{KIND_LABEL[p.kind]}</b>
                  {p.kind === "state" || p.kind === "priority" ? <span>→ {p.to.replaceAll("_", " ")}</span> : null}
                  {item.status !== "open" ? <span className="pill">{item.status}</span> : null}
                </div>
                {"body" in p ? (
                  <textarea rows={Math.min(14, Math.max(4, item.text.split("\n").length + 1))} value={item.text} disabled={pending || item.status !== "open"} onChange={(e) => setItem(i, { text: e.target.value })} aria-label={`${KIND_LABEL[p.kind]} text`} />
                ) : p.kind === "work_order" ? (
                  <p className="small" style={{ margin: 0 }}>{p.summary} · {p.type.replaceAll("_", " ")} · {p.priority}</p>
                ) : null}
                {"reason" in p && p.reason ? <p className="small muted" style={{ margin: 0 }}>{p.reason}</p> : null}
                {"sources" in p && p.sources.length ? (
                  <div className="chips">{p.sources.map((s) => <Link key={s} className="chip src-chip" href={docLink(s)} target="_blank">{s}</Link>)}</div>
                ) : "body" in p && p.kind === "reply" ? <p className="small msg-bad" style={{ margin: 0 }}>No document cited. Check product facts before sending.</p> : null}
                {warnings.map((w) => <p key={w} className="small assist-warn" style={{ margin: 0 }}>⚠ {w}</p>)}
                {item.status === "open" ? (
                  <div className="btn-group">
                    <button type="button" className="brand" disabled={pending} onClick={() => apply(i)}>{p.kind === "reply" ? "Send reply" : "Apply"}</button>
                    <button type="button" disabled={pending} onClick={() => setItem(i, { status: "dismissed" })}>Dismiss</button>
                  </div>
                ) : null}
                {item.message ? <p className={`small ${item.status === "applied" ? "msg-ok" : "msg-bad"}`} style={{ margin: 0 }}>{item.message}</p> : null}
              </div>
            );
          })}
          {result.sources.length ? (
            <p className="small muted" style={{ margin: 0 }}>
              Sources: {result.sources.map((s, i) => <span key={s.key}>{i ? " · " : ""}<Link href={docLink(s.key)} target="_blank">{s.key}</Link> {s.heading} (rev {s.revision})</span>)}
            </p>
          ) : null}
          <p className="small muted" style={{ margin: 0 }}>Drafted by {result.model}. Nothing changes until you apply it.</p>
        </div>
      ) : null}
    </section>
  );
}
