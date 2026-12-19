"use client";
// Live call assistant. The transcript comes from the microphone (browser speech recognition), from typing,
// or from a demo call read aloud. After each caller turn the assistant re-reads the whole transcript and
// updates its suggestions. Creating the ticket is always the agent's click.
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import type { CallInsight, CallLine } from "@helpdesk-lab/shared";
import { analyzeCallAction, createTicketFromCallAction } from "@/app/actions";
import { silentLineDelayMs } from "@helpdesk-lab/shared";
import { MicButton, speak, stopSpeaking, useDictation } from "@/components/dictation";
import { useVoiceMode } from "@/components/voice-mode";
import { SAMPLE_CALLS } from "./samples";

const docLink = (key: string) => {
  const [doc, sec] = key.split(" §");
  return `/knowledge/${encodeURIComponent(doc ?? "")}#s-${sec ?? ""}`;
};
const label = (s: string) => s.replaceAll("_", " ");

export function CallConsole() {
  const voice = useVoiceMode();
  // Read inside the demo loop, so switching voice mid-call takes effect from the next line.
  const voiceRef = useRef(voice);
  voiceRef.current = voice;
  const [lines, setLines] = useState<CallLine[]>([]);
  const [startedAt, setStartedAt] = useState<string | null>(null);
  const [speaker, setSpeaker] = useState<CallLine["speaker"]>("caller");
  const [draft, setDraft] = useState("");
  const [insight, setInsight] = useState<CallInsight | null>(null);
  const [analyzedCount, setAnalyzedCount] = useState(0);
  const [error, setError] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [playing, setPlaying] = useState(false);
  const linesRef = useRef(lines);
  linesRef.current = lines;
  const running = useRef(false);
  const rerun = useRef(false);
  const stopPlayback = useRef(false);
  // Bumped by Clear: an analysis that started before it is dropped when it returns.
  const gen = useRef(0);

  // Stop the demo call and any speech when leaving the page.
  useEffect(() => () => { stopPlayback.current = true; stopSpeaking(); }, []);

  const add = (line: CallLine) => {
    setStartedAt((s) => s ?? new Date().toISOString());
    setLines((cur) => [...cur, line]);
  };
  const dictation = useDictation({ continuous: true, onFinal: (t) => add({ speaker, text: t }) });

  // Voice switched off: stop the microphone and any speech; a demo call carries on as text.
  useEffect(() => {
    if (voice) return;
    dictation.cancel(); // abort, so a phrase still being heard doesn't add a line after voice is off
    stopSpeaking();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice]);

  // Re-analyze after each caller turn. One request at a time; if lines arrive meanwhile, run once more after.
  async function analyze() {
    if (running.current) { rerun.current = true; return; }
    running.current = true;
    setAnalyzing(true);
    try {
      do {
        rerun.current = false;
        const snapshot = linesRef.current;
        if (!snapshot.length) break;
        const g = gen.current;
        const out = await analyzeCallAction(snapshot);
        if (g !== gen.current) continue; // cleared meanwhile: this result belongs to the old call
        if (out.ok) { setInsight(out.insight); setAnalyzedCount(snapshot.length); setError(""); } else { setError(out.message); rerun.current = false; }
      } while (rerun.current);
    } finally {
      running.current = false;
      setAnalyzing(false);
    }
  }

  const last = lines.at(-1);
  useEffect(() => {
    if (last?.speaker === "caller") void analyze();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines.length]);

  async function play(id: string) {
    const call = SAMPLE_CALLS.find((c) => c.id === id);
    if (!call) return;
    reset();
    setPlaying(true);
    stopPlayback.current = false;
    for (const line of call.lines) {
      if (stopPlayback.current) break;
      add(line);
      if (voiceRef.current) {
        await speak(line.text, { voiceIndex: line.speaker === "caller" ? 1 : 0 });
        await new Promise((r) => setTimeout(r, 250));
      } else {
        await new Promise((r) => setTimeout(r, silentLineDelayMs(line.text)));
      }
    }
    setPlaying(false);
  }

  function reset() {
    gen.current++;
    rerun.current = false;
    stopPlayback.current = true;
    stopSpeaking();
    dictation.stop();
    setLines([]); setInsight(null); setStartedAt(null); setError(""); setAnalyzedCount(0);
  }

  return (
    <div className="call-grid">
      <section className="card">
        <div className="card-head"><h2>Call transcript</h2><span className="small muted">{lines.length} lines</span></div>
        <div className="card-body">
          <div className="btn-group" style={{ alignItems: "center" }}>
            <label className="small">Next speaker{" "}
              <select value={speaker} onChange={(e) => setSpeaker(e.target.value as CallLine["speaker"])}>
                <option value="caller">Caller</option><option value="agent">Agent (me)</option>
              </select>
            </label>
            {voice ? <MicButton large listening={dictation.listening} supported={dictation.supported} onStart={dictation.start} onStop={dictation.stop} label="Listen" /> : null}
            <button type="button" onClick={reset} disabled={!lines.length && !playing}>Clear</button>
          </div>
          {dictation.error ? <p className="small msg-bad" role="alert" style={{ margin: 0 }}>{dictation.error}</p> : null}
          <p className="small muted" style={{ margin: 0 }}>
            {voice
              ? <>The microphone hears one side, so switch the speaker as the call goes, or play a demo call.
                Speech is recognized by your browser's provider (Google in Chrome, Microsoft in Edge); this page stores nothing until you create a ticket.</>
              : <>Voice is off: type what each side says, or play a demo call as text. Turn voice on in the top bar to listen to the call.
                This page stores nothing until you create a ticket.</>}
          </p>
          <div className="btn-group">
            {SAMPLE_CALLS.map((c) => <button key={c.id} type="button" disabled={playing} onClick={() => void play(c.id)}>▶ {c.title}</button>)}
            {playing ? <button type="button" onClick={() => { stopPlayback.current = true; stopSpeaking(); }}>Stop demo</button> : null}
          </div>
          <ol className="transcript" aria-live="polite">
            {lines.map((l, i) => <li key={i} className={l.speaker}><b>{l.speaker === "caller" ? "Caller" : "Agent"}</b> {l.text}</li>)}
            {dictation.interim ? <li className={`${speaker} interim`} aria-hidden="true"><b>{speaker === "caller" ? "Caller" : "Agent"}</b> {dictation.interim}…</li> : null}
          </ol>
          <form className="inline-form" onSubmit={(e) => { e.preventDefault(); if (draft.trim()) { add({ speaker, text: draft.trim() }); setDraft(""); } }}>
            <label style={{ flex: 1 }}><span className="sr-only">Type a line</span><input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={2000} placeholder={`Type what the ${speaker} said`} style={{ width: "100%" }} /></label>
            <button disabled={!draft.trim()}>Add</button>
            <button type="button" disabled={!lines.length || analyzing} onClick={() => void analyze()}>Analyze now</button>
          </form>
        </div>
      </section>

      <section className="card" aria-live="polite">
        <div className="card-head">
          <h2>Assistant</h2>
          <span className="small muted">{analyzing ? "Listening…" : insight ? `Up to line ${analyzedCount}` : ""}</span>
        </div>
        <div className="card-body">
          {error ? <p className="small msg-bad" role="alert" style={{ margin: 0 }}>{error}</p> : null}
          {!insight ? <p className="muted small" style={{ margin: 0 }}>Suggestions appear after the caller speaks.</p> : <InsightView insight={insight} lines={lines} startedAt={startedAt} />}
        </div>
      </section>
    </div>
  );
}

function InsightView({ insight, lines, startedAt }: { insight: CallInsight; lines: CallLine[]; startedAt: string | null }) {
  const m = insight.matches;
  const pc = insight.possibleComplaint;
  return (
    <>
      <p style={{ margin: 0 }}>{insight.summary}</p>

      <div>
        <div className="form-section">Ask next</div>
        <ol className="questions">
          {insight.suggestedQuestions.map((q, i) => <li key={i}><b>{q.question}</b><br /><span className="small muted">{q.why}</span></li>)}
          {!insight.suggestedQuestions.length ? <li className="muted small">Nothing outstanding.</li> : null}
        </ol>
      </div>

      {pc.flag ? (
        <div className="assist-flag" role="note">
          <b>Possible complaint.</b> The caller said: {pc.evidence.map((q) => `“${q}”`).join(" · ")}
          <div className="small">Screening read: {Object.entries(pc.screening).map(([k, v]) => `${label(k)} ${v}`).join(" · ")} · patient impact {label(insight.patientImpact)}. You decide in the ticket's assessment panel.</div>
        </div>
      ) : null}
      {pc.needsLook ? (
        <p className="small assist-warn" role="note" style={{ margin: 0 }}>The assistant thinks this may be a complaint but couldn't quote the caller. Listen for it and assess in the ticket.</p>
      ) : null}
      {pc.droppedEvidence.length ? <p className="small muted" style={{ margin: 0 }}>Ignored quotes not found in the caller's words: {pc.droppedEvidence.map((q) => `“${q}”`).join(", ")}</p> : null}

      <div>
        <div className="form-section">Open in the manual</div>
        <ul className="plain">
          {insight.docs.map((d) => <li key={d.key}><Link href={docLink(d.key)} target="_blank">{d.key}</Link> {d.heading} <span className="muted small">({d.title})</span></li>)}
          {!insight.docs.length ? <li className="muted small">No section yet.</li> : null}
        </ul>
      </div>

      <dl className="fields">
        <div><dt>Caller</dt><dd>{m.contactName ? <b>{m.contactName}</b> : insight.caller.name ?? "—"}{m.contactName ? <span className="pill">matched</span> : insight.caller.name ? <span className="pill s-warn">not in contacts</span> : null}</dd></div>
        <div><dt>Lab</dt><dd>{m.accountName ?? insight.caller.lab ?? "—"}{m.accountName ? <span className="pill">matched</span> : null}</dd></div>
        <div><dt>Instrument</dt><dd>{m.assetLabel ?? ([insight.instrument.model, insight.instrument.serialNumber].filter(Boolean).join(" · ") || "—")}{m.assetLabel ? <span className="pill">matched</span> : insight.instrument.serialNumber ? <span className="pill s-warn">serial not found</span> : null}</dd></div>
        <div><dt>Error code</dt><dd>{insight.instrument.errorCode ?? "—"}</dd></div>
        <div><dt>Suggested</dt><dd>{label(insight.suggestedType)} · {insight.suggestedPriority} priority</dd></div>
      </dl>

      <CreateTicket insight={insight} lines={lines} startedAt={startedAt} />
      <p className="small muted" style={{ margin: 0 }}>Suggestions by {insight.model}. Check them against what you heard.</p>
    </>
  );
}

const defaultSubject = (insight: CallInsight) => insight.summary.split(/(?<=\.)\s/)[0]!.slice(0, 200);

function CreateTicket({ insight, lines, startedAt }: { insight: CallInsight; lines: CallLine[]; startedAt: string | null }) {
  // The subject follows the latest summary until the agent edits it.
  const [subject, setSubject] = useState("");
  const [edited, setEdited] = useState(false);
  const [requester, setRequester] = useState("");
  const [message, setMessage] = useState("");
  // Set when the ticket was created but the note failed: the next click only retries the note.
  const [ticketId, setTicketId] = useState<string | undefined>(undefined);
  const [pending, startTransition] = useTransition();
  const m = insight.matches;
  const shownSubject = edited ? subject : defaultSubject(insight);
  const note = [
    `Ticket created from a phone call that started ${startedAt ? new Date(startedAt).toLocaleString(undefined, { timeZoneName: "short" }) : "(unknown)"}.`,
    "",
    `Assistant summary: ${insight.summary}`,
    insight.possibleComplaint.flag ? `Possible complaint. Caller's words: ${insight.possibleComplaint.evidence.map((q) => `"${q}"`).join("; ")}` : "",
    "",
    "Transcript (speech recognition, may contain errors):",
    ...lines.map((l) => `${l.speaker === "caller" ? "Caller" : "Agent"}: ${l.text}`),
  ].filter((x, i, a) => x !== "" || a[i - 1] !== "").join("\n");

  return (
    <form className="create-from-call" onSubmit={(e) => {
      e.preventDefault();
      startTransition(async () => {
        const r = await createTicketFromCallAction({
          subject: shownSubject, requester, type: insight.suggestedType, priority: insight.suggestedPriority, startedAt: startedAt ?? new Date().toISOString(),
          accountId: m.accountId, contactId: m.contactId, assetId: m.assetId, note, ticketId,
        });
        if (r && !r.ok) {
          setMessage(r.message);
          if (r.ticketId) setTicketId(r.ticketId);
        }
      });
    }}>
      <div className="form-section">Create ticket</div>
      <label>Subject<input value={shownSubject} onChange={(e) => { setSubject(e.target.value); setEdited(true); }} required maxLength={200} /></label>
      {!m.contactId ? <label>Requester email (no contact matched)<input type="email" value={requester} onChange={(e) => setRequester(e.target.value)} required /></label> : null}
      <p className="small muted" style={{ margin: 0 }}>"Aware since" is set to when this call started. The transcript is saved as an internal note.</p>
      <div className="btn-group" style={{ alignItems: "center" }}>
        <button className="brand" disabled={pending || !lines.length}>{pending ? "Creating…" : "Create ticket"}</button>
        {message ? <span className="small msg-bad" role="alert">{message}</span> : null}
      </div>
    </form>
  );
}
