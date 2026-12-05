import { getSla } from "@/lib/api";
import { fmtMinutes } from "@/components/clock";
import { SlaEditor } from "./sla-editor";

export const dynamic = "force-dynamic";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default async function SettingsPage() {
  const sla = await getSla();
  const c = sla.calendar;
  return (
    <>
      <h1>Settings</h1>
      <section className="card">
        <h2>Business calendar</h2>
        <p>{c.workDays.map((d) => DAYS[d]).join(", ")} · {c.open}–{c.close} · {c.timeZone}</p>
        <p className="muted">Holidays: {c.holidays.length ? c.holidays.join(", ") : "none"}</p>
      </section>
      <section className="card scroll">
        <h2>SLA policies</h2>
        <p className="muted">For each clock, the first policy in this list that matches the ticket wins.</p>
        <table>
          <thead><tr><th>Policy</th><th>Matches</th><th>Clock</th><th>Start → stop</th><th>Target</th><th>Pauses in</th></tr></thead>
          <tbody>
            {sla.policies.flatMap((p) => p.metrics.map((m, i) => (
              <tr key={`${p.id}-${m.key}`}>
                <td>{i === 0 ? p.name : ""}</td>
                <td className="muted">{i === 0 ? [p.match.priorities?.join("/"), p.match.types?.join("/")].filter(Boolean).join(" · ") || "everything" : ""}</td>
                <td>{m.label}</td>
                <td>{m.start} → {m.stop}</td>
                <td>{fmtMinutes(m.targetMinutes)} {m.time === "business" ? "business" : "wall"}</td>
                <td>{m.pauseStates.join(", ") || "never"}</td>
              </tr>
            )))}
          </tbody>
        </table>
      </section>
      <SlaEditor initial={JSON.stringify(sla, null, 2)} />
    </>
  );
}
