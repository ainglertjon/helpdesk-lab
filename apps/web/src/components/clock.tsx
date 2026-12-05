import type { TicketDto } from "@/lib/api";
import { Time } from "./time";
import { relative } from "./badges";

export type Clock = TicketDto["clocks"][number];

const STATUS_LABEL: Record<Clock["status"], string> = {
  running: "Running", paused: "Paused", met: "Met", missed: "Missed", breached: "Breached", cancelled: "Cancelled", not_started: "Not started",
};

export function fmtMinutes(min: number): string {
  const m = Math.round(min);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h}h ${m % 60}m` : `${h}h`;
}

/** One status tone for pill, bar and list filters, so they never disagree. */
export function clockTone(c: Clock): "bad" | "warn" | "" {
  if (c.status === "breached" || c.status === "missed") return "bad";
  if (c.status === "running" && c.warningsPassed.length > 0) return "warn";
  return "";
}

/** The soonest due time among running clocks, or null. Breached clocks have no due time. */
export function nextDue(clocks: Clock[]): string | null {
  const due = clocks.filter((c) => c.status === "running" && c.dueAt).map((c) => c.dueAt as string);
  return due.sort()[0] ?? null;
}

export function ClockPill({ c, statusOnly = false }: { c: Clock; statusOnly?: boolean }) {
  const cls = clockTone(c) === "warn" ? "s-warn" : `s-${c.status}`;
  const status = clockTone(c) === "warn" ? "At risk" : STATUS_LABEL[c.status];
  return <span className={`pill ${cls}`} title={`${c.label}: ${fmtMinutes(c.elapsedMinutes)} of ${fmtMinutes(c.targetMinutes)}`}>{statusOnly ? status : `${c.label} · ${status}`}</span>;
}

/** A milestone row for the record page's SLA card. */
export function Milestone({ c }: { c: Clock }) {
  const pct = Math.min(100, Math.round(c.pct * 100));
  const rel = c.dueAt && c.status === "running" ? relative(c.dueAt) : null;
  return (
    <div className="milestone">
      <div className="top-row"><b>{c.label}</b><ClockPill c={c} statusOnly /></div>
      <div className={`bar ${clockTone(c)}`}><span style={{ width: `${pct}%` }} /></div>
      <span className="small muted">
        {fmtMinutes(c.elapsedMinutes)} of {fmtMinutes(c.targetMinutes)} {c.time === "business" ? "business" : "wall-clock"} · {pct}%
      </span>
      {c.dueAt ? (
        <span className="small">
          Due <Time iso={c.dueAt} />{rel ? <> · <span className={rel.overdue ? "overdue" : "muted"}>{rel.text}</span></> : null}
        </span>
      ) : null}
      <span className="small muted">Policy: {c.policy}</span>
    </div>
  );
}
