// Complaint screening: QMSR-based questions that suggest a decision, plus hard triggers that force "Complaint".
import { suggestDecision, type ComplaintSettings, type ReferenceSettings } from "@helpdesk-lab/shared";
import type { TicketDto } from "@/lib/api";
import { ticketFormAction } from "@/app/actions";
import { ActionForm, Submit } from "@/components/action-form";
import { RefInfo } from "@/components/ref-info";
import { LockIcon } from "@/components/icons";

const SUGGESTION = {
  complaint: { text: "Screening points to a complaint", cls: "p-urgent" },
  not_complaint: { text: "Screening points to not a complaint", cls: "" },
  needs_information: { text: "More information needed", cls: "p-high" },
} as const;

export function Screening({ t, settings, refs }: { t: TicketDto; settings: ComplaintSettings; refs: ReferenceSettings }) {
  const a = t.assessment;
  const act = ticketFormAction.bind(null, t.id);
  const fired = new Set(a.firedTriggers ?? []);
  const suggestion = suggestDecision(a.answers, settings);
  const hardTriggered = fired.size > 0;

  return (
    <div className="assess-cell screening">
      <div className="assess-head">
        <b className="field-label">Complaint screening<RefInfo field="ticket.complaint" refs={refs} label="What counts as a complaint" instance="screening" /></b>
        {hardTriggered
          ? <span className="badge p-urgent">Hard trigger: must be a complaint</span>
          : <span className={`badge ${SUGGESTION[suggestion].cls}`}>{SUGGESTION[suggestion].text}</span>}
      </div>
      <p className="small muted" style={{ margin: 0 }}>
        Under the QMSR (21 CFR 820, which adopts ISO 13485), a complaint alleges a deficiency in a device that has been
        released from our control, or in a service that affects its performance.
      </p>
      <details open={a.complaint === "not_assessed"}>
        <summary className="small">{a.answers && Object.keys(a.answers).length ? "Review answers" : "Answer the screening questions"}</summary>
        <ActionForm action={act} className="assess-form">
          <input type="hidden" name="kind" value="screening" />
          <ol className="questions">
            {settings.questions.map((q) => (
              <li key={q.id}>
                <div className="field-label">{q.text}<RefInfo field={`screening.${q.id}`} refs={refs} label="Screening question" /></div>
                {q.help ? <div className="small muted">{q.help}</div> : null}
                <div className="answers" role="radiogroup" aria-label={q.text}>
                  {(["yes", "no", "unknown"] as const).map((v) => (
                    <label key={v} className="check"><input type="radio" name={`q_${q.id}`} value={v} defaultChecked={(a.answers?.[q.id] ?? "unknown") === v} /> {v === "unknown" ? "Unknown" : v === "yes" ? "Yes" : "No"}</label>
                  ))}
                </div>
              </li>
            ))}
          </ol>
          <div className="field-label"><b>Hard triggers</b><RefInfo field="screening.triggers" refs={refs} label="Hard triggers" /></div>
          <p className="small muted" style={{ margin: 0 }}>Any one of these makes the ticket a complaint and starts the reportability decision clock.</p>
          <div className="triggers">
            {settings.triggers.map((tr) => tr.kind === "manual" ? (
              <label key={tr.id} className="check">
                <input type="checkbox" name="trigger" value={tr.id} defaultChecked={(a.manualTriggers ?? []).includes(tr.id)} /> {tr.label}
                {tr.help ? <span className="small muted"> · {tr.help}</span> : null}
              </label>
            ) : (
              <div key={tr.id} className={`check auto ${fired.has(tr.id) ? "on" : ""}`}>
                <LockIcon /> <span>{tr.label} <span className="small muted">· {fired.has(tr.id) ? "fired" : "not fired"}{tr.help ? ` · ${tr.help}` : ""}</span></span>
              </div>
            ))}
          </div>
          <textarea name="note" placeholder="Notes on the screening (optional)" />
          <Submit>Save screening</Submit>
        </ActionForm>
      </details>
    </div>
  );
}
