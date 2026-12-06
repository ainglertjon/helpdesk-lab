import Link from "next/link";
import { getReport, type Tally } from "@/lib/api";
import { label, TierBadge } from "@/components/badges";
import { fmtHours, fmtPct, GroupedColumns, PercentBars, StatTile } from "@/components/charts";
import { BookIcon } from "@/components/icons";

export const dynamic = "force-dynamic";

const RANGES = [7, 30, 90] as const;

/** Attainment tone: red below 80%, amber below 95%. */
const tone = (x: number | null) => (x === null ? undefined : x < 0.8 ? "bad" : x < 0.95 ? "warn" : "ok");
const detail = (t: Tally) => `${t.met} met · ${t.missed} missed${t.open ? ` · ${t.open} running` : ""}`;

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const { days: d } = await searchParams;
  const days = RANGES.find((r) => String(r) === d) ?? 30;
  const r = await getReport(days);
  const bucketLabel = (key: string) => {
    const dt = new Date(`${key}T12:00:00Z`);
    const s = dt.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
    return r.weekly ? `Wk of ${s}` : s;
  };

  return (
    <>
      <section className="card">
        <div className="page-head">
          <div className="page-title">
            <span className="tile tile-report"><BookIcon /></span>
            <div><div className="eyebrow">Reports · {r.timeZone}</div><h1>Service Performance</h1></div>
          </div>
          <nav className="views" aria-label="Date range" style={{ padding: 0 }}>
            {RANGES.map((n) => <Link key={n} href={`/reports?days=${n}`} aria-current={n === days ? "page" : undefined}>Last {n} days</Link>)}
          </nav>
        </div>
        <div className="stats">
          <StatTile label="Tickets created" value={String(r.tickets.created)} note={`${r.tickets.resolved} resolved in range`} />
          <StatTile label="Open backlog" value={String(r.tickets.backlog)} note={`${r.tickets.breachedOpen} with a breached clock`} tone={r.tickets.breachedOpen ? "bad" : undefined} />
          <StatTile label="SLA attainment" value={fmtPct(r.tickets.attainment.attainment)} note={detail(r.tickets.attainment)} tone={tone(r.tickets.attainment.attainment)} />
          <StatTile label="Median first reply" value={fmtHours(r.tickets.medianHoursToFirstReply)} note="Wall-clock, created → first reply" />
          <StatTile label="Median resolution" value={fmtHours(r.tickets.medianHoursToResolution)} note="Wall-clock, created → resolved" />
          <StatTile label="Complaint rate" value={fmtPct(r.regulatory.complaintRate)} note={`${r.regulatory.complaints} of ${r.tickets.created} tickets`} />
        </div>
      </section>

      <div className="report-grid">
        <section className="card">
          <div className="card-head"><h2>Ticket Volume</h2><span className="small muted">{r.weekly ? "Per week" : "Per day"}</span></div>
          <GroupedColumns
            title={`Tickets created and resolved per ${r.weekly ? "week" : "day"}, last ${days} days`}
            data={r.volume.map((v) => ({ key: v.bucket, values: [v.created, v.resolved] as [number, number] }))}
            series={["Created", "Resolved"]}
            labelOf={bucketLabel}
          />
        </section>

        <section className="card">
          <div className="card-head"><h2>SLA Attainment by Milestone</h2><span className="small muted">Tickets created in range</span></div>
          <PercentBars rows={r.sla.map((s) => ({ label: s.label, value: s.attainment, detail: detail(s) }))} />
        </section>
      </div>

      <section className="card">
        <div className="card-head"><h2>Complaints &amp; Regulatory Reporting</h2><Link href="/?view=complaint_triage" className="small">Needs decision</Link></div>
        <div className="stats">
          <StatTile label="Complaints" value={String(r.regulatory.complaints)} note={`${r.regulatory.decided} ${r.regulatory.decided === 1 ? "ticket" : "tickets"} with a decision`} />
          <StatTile label="Awaiting complaint decision" value={String(r.regulatory.awaitingDecision)} note="Open tickets, any age" tone={r.regulatory.awaitingDecision ? "warn" : undefined} />
          <StatTile label="Decided on time" value={fmtPct(r.regulatory.decisionOnTime.attainment)} note={detail(r.regulatory.decisionOnTime)} tone={tone(r.regulatory.decisionOnTime.attainment)} />
          <StatTile label="FDA MDR reportable" value={String(r.regulatory.mdrReportable)} note={`On time: ${fmtPct(r.regulatory.mdr.attainment)} · ${detail(r.regulatory.mdr)}`} tone={r.regulatory.mdr.missed ? "bad" : undefined} />
          <StatTile label="EU IVDR reportable" value={String(r.regulatory.ivdrReportable)} note={`On time: ${fmtPct(r.regulatory.ivdr.attainment)} · ${detail(r.regulatory.ivdr)}`} tone={r.regulatory.ivdr.missed ? "bad" : undefined} />
        </div>
        {r.regulatory.patientImpact.length ? (
          <div className="scroll" style={{ paddingTop: 8 }}>
            <table className="dt">
              <thead><tr><th>Patient impact (complaints)</th><th>Count</th></tr></thead>
              <tbody>{r.regulatory.patientImpact.map((p) => <tr key={p.impact}><td>{label(p.impact)}</td><td>{p.count}</td></tr>)}</tbody>
            </table>
          </div>
        ) : null}
      </section>

      <section className="card">
        <div className="card-head"><h2>Field Service</h2><Link href="/dispatch" className="small">Dispatch board</Link></div>
        <div className="stats">
          <StatTile label="Work orders" value={String(r.field.created)} note={`${r.field.completed} completed · ${r.field.open} open`} />
          <StatTile label="On site within SLA" value={fmtPct(r.field.onsite.attainment)} note={detail(r.field.onsite)} tone={tone(r.field.onsite.attainment)} />
          <StatTile label="Median time to on site" value={fmtHours(r.field.medianHoursToOnsite)} note="Wall-clock, created → on site" />
          <StatTile label="First-time fix" value={fmtPct(r.field.firstTimeFix)} note={`${r.field.fixedTickets} ${r.field.fixedTickets === 1 ? "ticket" : "tickets"} with completed field work`} />
          <StatTile label="Skill gaps" value={String(r.field.skillGaps)} note="Assigned tech not trained on the product line" tone={r.field.skillGaps ? "warn" : undefined} />
        </div>
        <div className="scroll" style={{ paddingTop: 8 }}>
          <table className="dt">
            <thead><tr><th>Technician</th><th>Assigned</th><th>Completed</th><th>Scheduled hours</th><th>Utilization</th><th>On site within SLA</th></tr></thead>
            <tbody>
              {r.field.technicians.map((t) => (
                <tr key={t.id}>
                  <td data-label="Technician"><b>{t.name}</b></td>
                  <td data-label="Assigned">{t.assigned}</td>
                  <td data-label="Completed">{t.completed}</td>
                  <td data-label="Scheduled hours">{t.scheduledHours.toFixed(1)}</td>
                  <td data-label="Utilization">{fmtPct(t.utilization)}</td>
                  <td data-label="On site within SLA">{fmtPct(t.onsite.attainment)} <span className="small muted">({detail(t.onsite)})</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="report-grid">
        <section className="card">
          <div className="card-head"><h2>Instruments</h2><span className="small muted">{r.instruments.downNow} down · {r.instruments.degradedNow} degraded now</span></div>
          {r.instruments.top.length ? (
            <div className="scroll">
              <table className="dt">
                <thead><tr><th>Instrument</th><th>Status</th><th>Tickets</th><th>Complaints</th><th>Work orders</th></tr></thead>
                <tbody>
                  {r.instruments.top.map((a) => (
                    <tr key={a.id}>
                      <td data-label="Instrument"><Link href={`/assets/${a.id}`}>{a.label}</Link></td>
                      <td data-label="Status"><span className={`status-${a.status}`}>{label(a.status)}</span></td>
                      <td data-label="Tickets">{a.tickets}</td>
                      <td data-label="Complaints">{a.complaints}</td>
                      <td data-label="Work orders">{a.workOrders}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <div className="empty">No instrument tickets in range.</div>}
        </section>

        <section className="card">
          <div className="card-head"><h2>Accounts</h2><span className="small muted">Tickets created in range</span></div>
          {r.accounts.length ? (
            <div className="scroll">
              <table className="dt">
                <thead><tr><th>Account</th><th>Tickets</th><th>Open</th><th>Complaints</th><th>SLA attainment</th></tr></thead>
                <tbody>
                  {r.accounts.map((a) => (
                    <tr key={a.id}>
                      <td data-label="Account"><Link href={`/accounts/${a.id}`}>{a.name}</Link> <TierBadge tier={a.tier} /></td>
                      <td data-label="Tickets">{a.tickets}</td>
                      <td data-label="Open">{a.open}</td>
                      <td data-label="Complaints">{a.complaints}</td>
                      <td data-label="SLA attainment">{fmtPct(a.attainment)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <div className="empty">No account tickets in range.</div>}
        </section>
      </div>

      <section className="card">
        <details>
          <summary className="card-head" style={{ cursor: "pointer" }}><h2>How these are calculated</h2></summary>
          <ul className="definitions">
            <li><b>Range:</b> tickets and work orders created in the last {days} days. Backlog, awaiting-decision and instrument status are as of now.</li>
            <li><b>SLA attainment:</b> met ÷ (met + missed) for finished clocks. A clock that has breached but is still open counts as missed. Running and paused clocks are left out. Targets and business hours come from Settings.</li>
            <li><b>Median first reply / resolution / time to on site:</b> actual elapsed wall-clock time, so they're comparable across policies.</li>
            <li><b>Complaint rate:</b> tickets marked “Complaint” ÷ tickets created.</li>
            <li><b>Reports on time:</b> MDR / IVDR clocks that stopped (report submitted) within their deadline ÷ those finished or overdue.</li>
            <li><b>First-time fix:</b> of tickets with completed field work, the share that needed exactly one (non-cancelled) work order.</li>
            <li><b>Utilization:</b> a technician's scheduled work-order hours in the range up to now ÷ business hours in the same window.</li>
          </ul>
        </details>
      </section>
    </>
  );
}
