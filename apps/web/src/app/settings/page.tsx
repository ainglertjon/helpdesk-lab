import { getSla } from "@/lib/api";
import { fmtMinutes } from "@/components/clock";
import { GearIcon } from "@/components/icons";
import { stateLabel } from "@/components/badges";
import { SlaEditor } from "./sla-editor";

export const dynamic = "force-dynamic";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default async function SettingsPage() {
  const sla = await getSla();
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
                  <td data-label="Applies to" className="muted">{i === 0 ? [p.match.priorities?.join(", "), p.match.types?.join(", ")].filter(Boolean).join(" · ") || "Everything" : ""}</td>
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

      <SlaEditor initial={JSON.stringify(sla, null, 2)} />
    </>
  );
}
