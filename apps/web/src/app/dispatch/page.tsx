import Link from "next/link";
import { localParts, zonedInstant } from "@helpdesk-lab/shared";
import { getBoard, getSla } from "@/lib/api";
import { label, PriorityBadge } from "@/components/badges";
import { ClockPill } from "@/components/clock";
import { ClockIcon } from "@/components/icons";
import { svcTime, woNumber, WoStatus } from "@/components/work-orders";

export const dynamic = "force-dynamic";

const FIRST_HOUR = 6;
const LAST_HOUR = 20;
const SPAN_MIN = (LAST_HOUR - FIRST_HOUR) * 60;

function shiftDate(ymd: string, days: number) {
  const [y, m, d] = ymd.split("-").map(Number);
  const t = new Date(Date.UTC(y!, m! - 1, d! + days));
  return t.toISOString().slice(0, 10);
}

export default async function DispatchPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const sla = await getSla();
  const tz = sla.calendar.timeZone;
  const today = (() => { const p = localParts(new Date(), tz); return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`; })();
  const { date: q } = await searchParams;
  const date = q && /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : today;
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const from = zonedInstant(y, m, d, FIRST_HOUR, 0, tz);
  const to = zonedInstant(y, m, d, LAST_HOUR, 0, tz);
  const { technicians, scheduled, unscheduled } = await getBoard(from, to);

  const pos = (iso: string) => ((new Date(iso).getTime() - from.getTime()) / 60000 / SPAN_MIN) * 100;
  const nowPct = pos(new Date().toISOString());
  const hours = Array.from({ length: LAST_HOUR - FIRST_HOUR }, (_, i) => FIRST_HOUR + i);
  const dayLabel = from.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: tz });

  return (
    <>
      <section className="card">
        <div className="page-head">
          <div className="page-title">
            <span className="tile tile-wo"><ClockIcon /></span>
            <div><div className="eyebrow">Dispatch · {tz}</div><h1>{dayLabel}</h1></div>
          </div>
          <div className="btn-group">
            <Link href={`/dispatch?date=${shiftDate(date, -1)}`} className="btn">‹ Prev</Link>
            <Link href="/dispatch" className="btn">Today</Link>
            <Link href={`/dispatch?date=${shiftDate(date, 1)}`} className="btn">Next ›</Link>
            <Link href="/technicians" className="btn">Technicians</Link>
          </div>
        </div>

        <div className="scroll">
          <div className="board" style={{ ["--cols" as string]: hours.length }}>
            <div className="board-head">
              <div className="board-tech">Technician</div>
              <div className="board-hours">{hours.map((h) => <span key={h}>{h % 12 || 12}{h < 12 ? "a" : "p"}</span>)}</div>
            </div>
            {technicians.length === 0 ? <div className="empty">No active technicians. <Link href="/technicians">Add one</Link>.</div> : null}
            {technicians.map((t) => {
              const jobs = scheduled.filter((w) => w.technician?.id === t.id && w.scheduledStart && w.scheduledEnd);
              return (
                <div key={t.id} className="board-row">
                  <div className="board-tech">
                    <b>{t.name}</b>
                    <span className="small muted">{t.region ?? ""}</span>
                    <span className="small muted">{t.skills.map(label).join(", ") || "No skills listed"}</span>
                  </div>
                  <div className="board-track">
                    {nowPct > 0 && nowPct < 100 ? <span className="board-now" style={{ left: `${nowPct}%` }} /> : null}
                    {jobs.map((w) => {
                      const left = Math.max(0, pos(w.scheduledStart!));
                      const right = Math.min(100, pos(w.scheduledEnd!));
                      return (
                        <Link key={w.id} href={`/work-orders/${w.id}`} className={`job job-${w.status} job-p-${w.priority}`} style={{ left: `${left}%`, width: `${Math.max(2, right - left)}%` }}
                          title={`${woNumber(w.number)} · ${w.summary} · ${svcTime(w.scheduledStart, tz)}–${svcTime(w.scheduledEnd, tz, { hour: "numeric", minute: "2-digit" })}`}>
                          <b>{woNumber(w.number)}</b> {w.account.name}
                          <span>{label(w.status)}{w.skillGap ? " · skill gap" : ""}</span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <div className="page-meta" style={{ paddingTop: 10 }}>
          <span className="legend job-scheduled">Scheduled</span> <span className="legend job-dispatched">Dispatched / en route</span> <span className="legend job-on_site">On site</span> <span className="legend job-completed">Completed</span>
        </div>
      </section>

      <section className="card">
        <div className="card-head"><h2>Needs Scheduling ({unscheduled.length})</h2><Link href="/work-orders/new" className="small">New work order</Link></div>
        {unscheduled.length === 0 ? <div className="empty">Everything is scheduled.</div> : (
          <div className="queue">
            {unscheduled.map((w) => (
              <Link key={w.id} href={`/work-orders/${w.id}`} className="queue-card">
                <div className="assess-head"><b>{woNumber(w.number)}</b><PriorityBadge p={w.priority} /></div>
                <div>{w.summary}</div>
                <div className="small muted">{w.account.name}{w.account.city ? ` · ${w.account.city}, ${w.account.region ?? ""}` : ""}</div>
                <div className="small muted">{label(w.type)}{w.asset ? ` · ${w.asset.model} ${w.asset.serialNumber}` : ""}</div>
                <div className="clocks"><WoStatus status={w.status} />{w.clocks.map((c) => <ClockPill key={c.key} c={c} />)}</div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
