import Link from "next/link";
import { getTickets, type TicketDto } from "@/lib/api";
import { ClockPill, clockTone, nextDue } from "@/components/clock";
import { PriorityBadge, relative, stateLabel, typeLabel } from "@/components/badges";
import { PlusIcon, TicketIcon } from "@/components/icons";

export const dynamic = "force-dynamic";

const DONE = new Set(["resolved", "closed", "cancelled"]);
const PRIORITY_RANK: Record<string, number> = { urgent: 0, high: 1, normal: 2, low: 3 };

// Saved list views. The key goes in ?view=.
const VIEWS: Record<string, { label: string; test: (t: TicketDto) => boolean }> = {
  open: { label: "All Open Tickets", test: (t) => !DONE.has(t.state) },
  at_risk: { label: "At Risk or Breached", test: (t) => !DONE.has(t.state) && t.clocks.some((c) => clockTone(c) !== "") },
  new: { label: "New and Unanswered", test: (t) => t.state === "new" },
  waiting: { label: "Waiting on Others", test: (t) => t.state.startsWith("pending") },
  done: { label: "Resolved and Closed", test: (t) => DONE.has(t.state) },
  all: { label: "All Tickets", test: () => true },
};

function matches(t: TicketDto, q: string): boolean {
  const s = q.trim().toLowerCase().replace(/^#/, "");
  return !s || t.subject.toLowerCase().includes(s) || t.requester.toLowerCase().includes(s) || String(t.number) === s;
}

export default async function TicketsPage({ searchParams }: { searchParams: Promise<{ view?: string; q?: string }> }) {
  const { view: viewParam, q = "" } = await searchParams;
  const viewKey = viewParam && viewParam in VIEWS ? viewParam : "open";
  const view = VIEWS[viewKey]!;
  const all = await getTickets();
  const now = Date.now();

  const rows = all
    .filter((t) => view.test(t) && matches(t, q))
    .map((t) => ({ t, due: nextDue(t.clocks), breached: t.clocks.some((c) => c.status === "breached") }))
    // Most urgent first: breached, then soonest due, then priority, then newest.
    .sort((a, b) =>
      Number(b.breached) - Number(a.breached) ||
      (a.due ?? "9999").localeCompare(b.due ?? "9999") ||
      (PRIORITY_RANK[a.t.priority] ?? 9) - (PRIORITY_RANK[b.t.priority] ?? 9) ||
      b.t.number - a.t.number);

  return (
    <section className="card">
      <div className="page-head">
        <div className="page-title">
          <span className="tile tile-ticket"><TicketIcon /></span>
          <div>
            <div className="eyebrow">Tickets</div>
            <h1>{view.label}</h1>
          </div>
        </div>
        <Link href="/tickets/new" className="btn brand"><PlusIcon />New</Link>
      </div>
      <div className="page-meta">
        {rows.length} {rows.length === 1 ? "item" : "items"} · Sorted by next due{q ? <> · Search: “{q}” · <Link href={`/?view=${viewKey}`}>Clear</Link></> : null}
      </div>
      <nav className="views" aria-label="List views">
        {Object.entries(VIEWS).map(([key, v]) => (
          <Link key={key} href={`/?view=${key}${q ? `&q=${encodeURIComponent(q)}` : ""}`} aria-current={key === viewKey ? "page" : undefined}>{v.label}</Link>
        ))}
      </nav>

      {rows.length === 0 ? (
        <div className="empty">
          {all.length === 0 ? <>No tickets yet. <Link href="/tickets/new">Create the first one</Link>.</> : "No tickets match this view."}
        </div>
      ) : (
        <div className="scroll">
          <table className="dt">
            <thead>
              <tr><th className="num">Number</th><th>Subject</th><th>Priority</th><th>Status</th><th>Type</th><th>Next due</th><th>SLA</th></tr>
            </thead>
            <tbody>
              {rows.map(({ t, due, breached }) => {
                const rel = due ? relative(due, now) : null;
                return (
                  <tr key={t.id}>
                    <td className="num" data-label="Number"><Link href={`/tickets/${t.id}`}>{String(t.number).padStart(5, "0")}</Link></td>
                    <td className="subject" data-label="Subject"><Link href={`/tickets/${t.id}`}>{t.subject}</Link><div className="small muted">{t.requester}</div></td>
                    <td data-label="Priority"><PriorityBadge p={t.priority} /></td>
                    <td data-label="Status">{stateLabel(t.state)}</td>
                    <td data-label="Type">{typeLabel(t.type)}</td>
                    <td data-label="Next due">
                      {breached ? <span className="overdue">Overdue</span>
                        : rel ? <span className={rel.overdue ? "overdue" : ""}>{rel.text}</span>
                        : <span className="muted">—</span>}
                    </td>
                    <td data-label="SLA"><div className="clocks">{t.clocks.map((c) => <ClockPill key={c.key} c={c} />)}</div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
