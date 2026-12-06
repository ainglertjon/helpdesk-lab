// Complaint & reportability panel: complaint decision, patient impact, FDA MDR and EU IVDR,
// each with its deadline clock, the decision history lives in the activity feed.
import type { ComplaintSettings, ReferenceSettings } from "@helpdesk-lab/shared";
import { Screening } from "./screening";
import { COMPLAINT_STATUSES, IVDR_DECISIONS, isReportable, MDR_DECISIONS, PATIENT_IMPACTS, type Regime } from "@helpdesk-lab/shared";
import type { TicketDto } from "@/lib/api";
import { ticketFormAction } from "@/app/actions";
import { ActionForm, Submit } from "@/components/action-form";
import { RefInfo } from "@/components/ref-info";
import { label } from "@/components/badges";
import { Milestone } from "@/components/clock";
import { Time } from "@/components/time";
import { TzField } from "@/components/tz-field";

function Decision({ value }: { value: string }) {
  const tone = value.startsWith("reportable") || value.endsWith("_day") || value === "complaint" ? "p-urgent"
    : value === "not_assessed" || value === "unknown" ? "p-high" : "";
  return <span className={`badge ${tone}`}>{label(value)}</span>;
}

export function AssessmentPanel({ t, refs, complaintSettings }: { t: TicketDto; refs: ReferenceSettings; complaintSettings: ComplaintSettings }) {
  const act = ticketFormAction.bind(null, t.id);
  const a = t.assessment;
  const clock = (key: string) => t.clocks.find((c) => c.key === key);

  const regime = (r: Regime) => {
    const decision = r === "mdr" ? a.mdr : a.ivdr;
    const options = r === "mdr" ? MDR_DECISIONS : IVDR_DECISIONS;
    const submitted = r === "mdr" ? a.mdrSubmitted : a.ivdrSubmitted;
    const c = clock(r === "mdr" ? "mdr_report" : "ivdr_report");
    const decisionClock = r === "mdr" ? clock("reportability_decision") : undefined;
    return (
      <div className="assess-cell">
        <div className="assess-head">
          <b className="field-label">{r === "mdr" ? "US · FDA MDR" : "EU · IVDR vigilance"}<RefInfo field={r === "mdr" ? "ticket.mdr" : "ticket.ivdr"} refs={refs} label={r === "mdr" ? "FDA Medical Device Reporting" : "EU IVDR vigilance"} /></b>
          <Decision value={decision} />
        </div>
        {decisionClock ? <Milestone c={decisionClock} /> : null}
        {c ? <Milestone c={c} /> : null}
        {submitted ? (
          <p className="small" style={{ margin: 0 }}>Submitted <Time iso={submitted.at} /> · ref <b>{submitted.reference}</b></p>
        ) : isReportable(r, a) ? (
          <ActionForm action={act} className="assess-form">
            <input type="hidden" name="kind" value="report_submitted" />
            <input type="hidden" name="regime" value={r} />
            <TzField />
            <span className="small field-label"><b>Record submission</b><RefInfo field="ticket.reportSubmitted" refs={refs} label="Recording a submitted report" instance={r} /></span>
            <input name="reference" required placeholder={r === "mdr" ? "MDR report number" : "Competent authority reference"} maxLength={80} />
            <label>Submitted at (leave blank for now)<input name="submittedAt" type="datetime-local" /></label>
            <Submit>Mark submitted</Submit>
          </ActionForm>
        ) : null}
        <details>
          <summary className="small">Change decision</summary>
          <ActionForm action={act} className="assess-form">
            <input type="hidden" name="kind" value="reportability" />
            <input type="hidden" name="regime" value={r} />
            <select name="to" defaultValue={decision}>{options.map((o) => <option key={o} value={o}>{label(o)}</option>)}</select>
            <textarea name="rationale" required minLength={5} placeholder="Why? This becomes part of the MDR / vigilance file." />
            <Submit>Save decision</Submit>
          </ActionForm>
        </details>
      </div>
    );
  };

  const cd = clock("complaint_decision");
  return (
    <section className="card">
      <div className="card-head">
        <h2>Complaint &amp; Reportability</h2>
        <span className="small muted">Decisions and reasons are logged in Activity</span>
      </div>
      <div className="assess-grid">
        <Screening t={t} settings={complaintSettings} refs={refs} />
        <div className="assess-cell">
          <div className="assess-head">
            <b className="field-label">Complaint<RefInfo field="ticket.complaint" refs={refs} label="Is this a complaint?" /></b>
            <Decision value={a.complaint} />
          </div>
          {cd ? <Milestone c={cd} /> : null}
          <details open={a.complaint === "not_assessed"}>
            <summary className="small">{a.complaint === "not_assessed" ? "Decide" : "Change decision"}</summary>
            <p className="small muted" style={{ margin: "6px 0" }}>
              {(t.assessment.firedTriggers ?? []).length
                ? "A hard trigger applies, so this ticket must stay a complaint."
                : `Use the screening above. Recording "Not a complaint" against its suggestion needs a justification of at least ${complaintSettings.overrideMinChars} characters.`}
            </p>
            <ActionForm action={act} className="assess-form">
              <input type="hidden" name="kind" value="complaint" />
              <select name="to" defaultValue={a.complaint}>{COMPLAINT_STATUSES.map((o) => <option key={o} value={o}>{label(o)}</option>)}</select>
              <textarea name="rationale" required minLength={5} placeholder="Reason for the decision. If you won't investigate, say why." />
              <Submit>Save</Submit>
            </ActionForm>
          </details>
        </div>

        <div className="assess-cell">
          <div className="assess-head">
            <b className="field-label">Patient impact<RefInfo field="ticket.patientImpact" refs={refs} label="Patient impact" /></b>
            <Decision value={a.patientImpact} />
          </div>
          <details>
            <summary className="small">Update</summary>
            <ActionForm action={act} className="assess-form">
              <input type="hidden" name="kind" value="impact" />
              <select name="to" defaultValue={a.patientImpact}>{PATIENT_IMPACTS.map((o) => <option key={o} value={o}>{label(o)}</option>)}</select>
              <textarea name="rationale" placeholder="What happened to results or patient care? (optional)" />
              <Submit>Save</Submit>
            </ActionForm>
          </details>
          <details>
            <summary className="small">Decision aid</summary>
            <ol className="small aid">
              <li>Did the instrument or assay fail to meet its performance claims, or malfunction?</li>
              <li>Was an erroneous or delayed result reported, or could it have been?</li>
              <li>Did, or could, that result contribute to death or serious injury, for example wrong or delayed antimicrobial therapy?</li>
              <li>Is remedial action needed to prevent an unreasonable risk to public health (5-day report)?</li>
              <li>Is the device on the EU market? If so, assess IVDR separately.</li>
            </ol>
            <p className="small muted" style={{ margin: 0 }}>Prompts only. The decision follows your company's written MDR and vigilance procedures.</p>
          </details>
        </div>

        {regime("mdr")}
        {regime("ivdr")}
      </div>
    </section>
  );
}
