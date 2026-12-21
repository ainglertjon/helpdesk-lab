"use client";
// Ticket assistant panel: type or dictate an instruction, review what the assistant proposes, apply or dismiss.
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { AUTO_SEND_SECONDS, endsPushToTalk, isPushToTalk, lintCustomerText, restoreInstruction, type AssistResult, type Proposal } from "@helpdesk-lab/shared";
import { applyProposalAction, assistCommandAction } from "@/app/actions";
import { MicButton, speak, stopSpeaking, useDictation } from "@/components/dictation";
import { useVoiceMode } from "@/components/voice-mode";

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
  const voice = useVoiceMode();
  // In voice mode answers are read aloud unless the agent unticks it.
  const [readAloud, setReadAloud] = useState(true);
  // Seconds left before a dictated instruction is sent; null when no send is pending.
  const [countdown, setCountdown] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();
  // True while the instruction holds dictated text the agent hasn't edited: only that is sent automatically.
  const dictated = useRef(false);
  const dictation = useDictation({
    onFinal: (t) => { dictated.current = true; setInstruction((cur) => (cur ? `${cur} ${t}` : t)); },
  });
  // Read after an await, so an answer that arrives after Voice off, "Read answers aloud" unticked or
  // leaving the page is not spoken.
  const voiceRef = useRef(voice);
  voiceRef.current = voice;
  const readAloudRef = useRef(readAloud);
  readAloudRef.current = readAloud;
  const mounted = useRef(true);
  // Stop reading aloud when the panel goes away (navigating to another ticket).
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; stopSpeaking(); };
  }, []);

  // Push-to-talk state (Alt+V held); see the effect below.
  const holding = useRef(false);

  // Voice switched off: stop listening and speaking, and drop any pending automatic send.
  useEffect(() => {
    if (voice) return;
    dictation.cancel(); // abort, so a phrase still being heard isn't added after voice is off
    stopSpeaking();
    setCountdown(null);
    dictated.current = false;
    holding.current = false; // the keyup listener is gone, so a held Alt+V would never be released
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice]);

  // When dictation ends with dictated text, count down and send, so a spoken instruction needs no click.
  const wasListening = useRef(false);
  useEffect(() => {
    const ended = wasListening.current && !dictation.listening;
    wasListening.current = dictation.listening;
    if (ended && voice && dictated.current && instruction.trim()) setCountdown(AUTO_SEND_SECONDS);
    if (dictation.listening) setCountdown(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dictation.listening]);

  // At 0 the send waits for a request (or apply) in flight, then goes out.
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) { if (pending) return; setCountdown(null); ask(); return; }
    const t = setTimeout(() => setCountdown((c) => (c === null ? null : c - 1)), 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countdown, pending]);

  const cancelSend = () => { setCountdown(null); dictated.current = false; };
  // Escape cancels an automatic send, wherever focus is.
  const counting = countdown !== null;
  useEffect(() => {
    if (!counting) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setCountdown(null); dictated.current = false; } };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [counting]);

  // Push-to-talk: hold Alt+V to speak, release to stop. Only while voice mode is on and the browser can listen.
  useEffect(() => {
    if (!voice || !dictation.supported) return;
    const down = (e: KeyboardEvent) => {
      if (!isPushToTalk(e)) return;
      e.preventDefault();
      if (e.repeat || holding.current) return;
      holding.current = true;
      if (!dictation.listening) dictation.start();
    };
    const up = (e: KeyboardEvent) => {
      if (!holding.current || !endsPushToTalk(e)) return;
      e.preventDefault(); // keeps a released Alt from opening the browser menu
      holding.current = false;
      dictation.stop();
    };
    // Switching windows while holding never delivers the keyup.
    const blur = () => { if (holding.current) { holding.current = false; dictation.stop(); } };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", blur); };
  }, [voice, dictation.supported, dictation.listening, dictation.start, dictation.stop]);

  function ask(text = instruction) {
    const value = text.trim();
    // One request at a time: a second one would replace the proposals while an apply is in flight.
    if (!value || pending) return;
    setCountdown(null);
    dictated.current = false;
    dictation.cancel(); // abort: a late final would land in the emptied box and be sent on its own
    stopSpeaking();
    setError("");
    // Emptied now, so anything said or typed during the request is kept as the next instruction.
    setInstruction("");
    startTransition(async () => {
      const out = await assistCommandAction(ticketId, value);
      if (!out.ok) {
        setError(out.message);
        setInstruction((cur) => restoreInstruction(value, cur));
        dictated.current = false; // nothing is sent automatically after an error
        setCountdown(null);
        return;
      }
      setAsked(value);
      setResult(out.result);
      setItems(out.result.proposals.map((p) => ({ proposal: p, status: "open", text: "body" in p ? p.body : "", message: "" })));
      if (mounted.current && voiceRef.current && readAloudRef.current) void speak(out.result.message);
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
        {voice ? (
          <label className="small muted" style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <input type="checkbox" checked={readAloud} onChange={(e) => { setReadAloud(e.target.checked); if (!e.target.checked) stopSpeaking(); }} /> Read answers aloud
          </label>
        ) : null}
      </div>
      {voice ? (
        <div className="card-body voice-bar">
          {dictation.supported ? <MicButton
            large
            listening={dictation.listening}
            supported={dictation.supported}
            onStart={dictation.start}
            onStop={dictation.stop}
            label="Speak"
          /> : null}
          <span className="small muted">
            {dictation.supported
              ? <>Click or hold <kbd>Alt</kbd> (<kbd>Option</kbd> on Mac)+<kbd>V</kbd> and say what to do. It's sent {AUTO_SEND_SECONDS} seconds after you stop, unless you cancel or edit it.
                Speech is recognized by your browser's provider (Google in Chrome, Microsoft in Edge).</>
              : "Use Chrome or Edge to speak instructions. Answers are still read aloud."}
          </span>
        </div>
      ) : null}
      <form className="card-body" onSubmit={(e) => { e.preventDefault(); ask(); }}>
        <label className="sr-only" htmlFor="assist-input">Instruction</label>
        <textarea
          id="assist-input"
          rows={2}
          value={dictation.listening && dictation.interim ? `${instruction} ${dictation.interim}`.trim() : instruction}
          readOnly={dictation.listening}
          onChange={(e) => { setInstruction(e.target.value); dictated.current = false; setCountdown(null); }}
          onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); ask(); } }}
          placeholder={`Tell the assistant what to do, e.g. "${EXAMPLES[0]}"`}
        />
        <div className="btn-group" style={{ alignItems: "center", justifyContent: "space-between" }}>
          {/* The live region stays mounted so its first text is announced; Cancel sits outside it. */}
          <span className="small">
            <span role="status">
              {countdown === null ? "" : countdown > 0 ? `Sending in ${countdown}…` : pending ? "Sending when the current request finishes…" : "Sending…"}
            </span>
            {countdown !== null ? <>{" "}<button type="button" className="link" onClick={cancelSend}>Cancel</button></> : null}
          </span>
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
                  <textarea maxLength={10000} rows={Math.min(14, Math.max(4, item.text.split("\n").length + 1))} value={item.text} disabled={pending || item.status !== "open"} onChange={(e) => setItem(i, { text: e.target.value })} aria-label={`${KIND_LABEL[p.kind]} text`} />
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
