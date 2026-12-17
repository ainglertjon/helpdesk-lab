import { getComplaintSettings, getMacros, getSla } from "@/lib/api";
import { JsonEditor } from "@/components/json-editor";
import { loadSampleDataAction, saveComplaintSettingsAction, saveMacrosAction } from "@/app/actions";
import { ActionForm, Submit } from "@/components/action-form";
import { fmtMinutes } from "@/components/clock";
import { GearIcon } from "@/components/icons";
import { stateLabel } from "@/components/badges";
import { SlaEditor } from "./sla-editor";

export const dynamic = "force-dynamic";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default async function SettingsPage() {
  const [sla, complaint, macros] = await Promise.all([getSla(), getComplaintSettings(), getMacros()]);
  const c = sla.calendar;
  return (
    <>
      <section className="card">
        <div className="page-head">
          <div className="page-title">
            <span className="tile tile-settings"><GearIcon /></span>
            <div><div className="eyebrow">Setup</div><h1>Service Settings</h1></div>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="card-head"><h2>Business Hours</h2></div>
        <div className="card-body">
          <dl className="highlights" style={{ padding: 0 }}>
            <div><dt>Days</dt><dd>{c.workDays.map((d) => DAYS[d]).join(", ")}</dd></div>
            <div><dt>Hours</dt><dd>{c.open}–{c.close}</dd></div>
            <div><dt>Time zone</dt><dd>{c.timeZone}</dd></div>
            <div><dt>Holidays</dt><dd>{c.holidays.length ? c.holidays.join(", ") : "None"}</dd></div>
          </dl>
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Entitlement Processes ({sla.policies.length})</h2>
          <span className="small muted">For each clock, the first matching policy wins</span>
        </div>
        <div className="scroll">
          <table className="dt">
            <thead><tr><th>Policy</th><th>Applies to</th><th>Milestone</th><th>Starts → stops</th><th>Target</th><th>Pauses in</th></tr></thead>
            <tbody>
              {sla.policies.flatMap((p) => p.metrics.map((m, i) => (
                <tr key={`${p.id}-${m.key}`}>
                  <td data-label="Policy">{i === 0 ? <b>{p.name}</b> : ""}</td>
                  <td data-label="Applies to" className="muted">{i === 0 ? [p.match.priorities?.join(", "), p.match.types?.join(", "), p.match.tiers?.length ? `${p.match.tiers.join(", ")} accounts` : ""].filter(Boolean).join(" · ") || "Everything" : ""}</td>
                  <td data-label="Milestone">{m.label}</td>
                  <td data-label="Starts → stops">{m.start.replace("_", " ")} → {m.stop.replace("_", " ")}</td>
                  <td data-label="Target">{fmtMinutes(m.targetMinutes)} {m.time === "business" ? "business" : "wall-clock"}</td>
                  <td data-label="Pauses in">{m.pauseStates.map(stateLabel).join(", ") || "Never"}</td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Field Service Policies ({sla.workOrderPolicies?.length ?? 0})</h2>
          <span className="small muted">Work order clocks; first matching policy wins</span>
        </div>
        <div className="scroll">
          <table className="dt">
            <thead><tr><th>Policy</th><th>Applies to</th><th>Milestone</th><th>Stops at</th><th>Target</th></tr></thead>
            <tbody>
              {(sla.workOrderPolicies ?? []).flatMap((p) => p.metrics.map((m, i) => (
                <tr key={`${p.id}-${m.key}`}>
                  <td data-label="Policy">{i === 0 ? <b>{p.name}</b> : ""}</td>
                  <td data-label="Applies to" className="muted">{i === 0 ? [p.match.priorities?.join(", "), p.match.tiers?.length ? `${p.match.tiers.join(", ")} accounts` : ""].filter(Boolean).join(" · ") || "Everything" : ""}</td>
                  <td data-label="Milestone">{m.label}</td>
                  <td data-label="Stops at">{m.stop.replace("_", " ")}</td>
                  <td data-label="Target">{fmtMinutes(m.targetMinutes)} {m.time === "business" ? "business" : "wall-clock"}</td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>
      </section>

      <SlaEditor initial={JSON.stringify(sla, null, 2)} />

      <JsonEditor
        title="Edit Complaint Screening"
        hint="Screening questions, which answer combinations suggest a decision (complaintWhen / notComplaintWhen list question ids that must all be “yes”), hard triggers (manual, from patient impact, or a repeat on the same instrument), and the minimum justification length for overriding the suggestion."
        initial={JSON.stringify(complaint, null, 2)}
        action={saveComplaintSettingsAction}
      />

      <JsonEditor
        title={`Edit Standard Responses (${macros.macros.length})`}
        hint="Macros the assistant can pull up and adapt. productLines limits a macro to some instruments (empty = all). Placeholders: {{contact.firstName}}, {{contact.name}}, {{account.name}}, {{asset.model}}, {{asset.serialNumber}}, {{ticket.number}}, {{ticket.subject}}, {{agent.name}}. Keep product facts in line with the documents under Knowledge."
        initial={JSON.stringify(macros, null, 2)}
        action={saveMacrosAction}
      />

      <section className="card">
        <details>
          <summary className="card-head" style={{ cursor: "pointer" }}><h2>Load Sample Data</h2></summary>
          <ActionForm action={loadSampleDataAction} className="card-body">
            <p className="small" style={{ margin: 0 }}>
              Replaces <b>all</b> tickets, work orders, technicians, labs, contacts and instruments with an invented sample set
              (4 labs, 7 instruments, 6 tickets, 3 technicians, 4 work orders). Settings are kept. This can't be undone.
            </p>
            <label>Type REPLACE to confirm<input name="confirm" required autoComplete="off" pattern="REPLACE" /></label>
            <Submit className="">Replace all data with sample data</Submit>
          </ActionForm>
        </details>
      </section>
    </>
  );
}
