import type { TicketDto } from "@/lib/api";

type Clock = TicketDto["clocks"][number];

const STATUS_LABEL: Record<Clock["status"], string> = {
  running: "Running", paused: "Paused", met: "Met", missed: "Missed", breached: "Breached", cancelled: "Cancelled", not_started: "Not started",
};

export function fmtMinutes(min: number): string {
  const m = Math.round(min);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h}h ${m % 60}m` : `${h}h`;
}

/** One status class for both the pill and the bar, so they never disagree. */
function tone(c: Clock): string {
  if (c.status === "breached" || c.status === "missed") return "bad";
  if (c.status === "running" && c.warningsPassed.length > 0) return "warn";
  return "";
}

export function ClockPill({ c }: { c: Clock }) {
  const t = tone(c);
  const cls = t === "warn" ? "s-warn" : `s-${c.status}`;
  return <span className={`pill ${cls}`} title={`${c.label}: ${fmtMinutes(c.elapsedMinutes)} of ${fmtMinutes(c.targetMinutes)}`}>{c.label} · {STATUS_LABEL[c.status]}</span>;
}

export function ClockCard({ c }: { c: Clock }) {
  const pct = Math.min(100, Math.round(c.pct * 100));
  return (
    <div className="clock">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <b>{c.label}</b>
        <ClockPill c={c} />
      </div>
      <div className={`bar ${tone(c)}`}><span style={{ width: `${pct}%` }} /></div>
      <span className="muted">
        {fmtMinutes(c.elapsedMinutes)} of {fmtMinutes(c.targetMinutes)} {c.time === "business" ? "business time" : "wall clock"} · {pct}%
        {c.dueAt ? ` · due ${new Date(c.dueAt).toLocaleString()}` : ""}
        {c.warningsPassed.length ? ` · warnings at ${c.warningsPassed.join("%, ")}%` : ""}
      </span>
      <span className="muted">Policy: {c.policy}</span>
    </div>
  );
}
