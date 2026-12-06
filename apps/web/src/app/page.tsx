import Link from "next/link";
import { getTickets, type TicketDto } from "@/lib/api";
import { clockTone } from "@/components/clock";
import { PlusIcon, TicketIcon } from "@/components/icons";
import { TicketTable } from "@/components/ticket-table";

export const dynamic = "force-dynamic";

const DONE = new Set(["resolved", "closed", "cancelled"]);

// Saved list views. The key goes in ?view=.
const VIEWS: Record<string, { label: string; test: (t: TicketDto) => boolean }> = {
  open: { label: "All Open Tickets", test: (t) => !DONE.has(t.state) },
  at_risk: { label: "At Risk or Breached", test: (t) => !DONE.has(t.state) && t.clocks.some((c) => clockTone(c) !== "") },
  down: { label: "Instrument Down", test: (t) => !DONE.has(t.state) && t.asset?.status === "down" },
  complaint_triage: { label: "Needs Complaint Decision", test: (t) => !DONE.has(t.state) && t.clocks.some((c) => c.key === "complaint_decision" && c.status !== "met" && c.status !== "missed") },
  reports_due: { label: "Regulatory Reports Due", test: (t) => t.clocks.some((c) => (c.key === "mdr_report" || c.key === "ivdr_report") && (c.status === "running" || c.status === "breached")) },
  complaints: { label: "All Complaints", test: (t) => t.assessment.complaint === "complaint" },
  new: { label: "New and Unanswered", test: (t) => t.state === "new" },
  waiting: { label: "Waiting on Others", test: (t) => t.state.startsWith("pending") },
  done: { label: "Resolved and Closed", test: (t) => DONE.has(t.state) },
  all: { label: "All Tickets", test: () => true },
};

function matches(t: TicketDto, q: string): boolean {
  const s = q.trim().toLowerCase().replace(/^#/, "");
  if (!s) return true;
  return [t.subject, t.requester, t.account?.name, t.contact?.name, t.asset?.serialNumber, t.asset?.model]
    .some((v) => v?.toLowerCase().includes(s)) || String(t.number) === s.replace(/^0+/, "");
}

export default async function TicketsPage({ searchParams }: { searchParams: Promise<{ view?: string; q?: string }> }) {
  const { view: viewParam, q = "" } = await searchParams;
  const viewKey = viewParam && viewParam in VIEWS ? viewParam : "open";
  const view = VIEWS[viewKey]!;
  const all = await getTickets();
  const rows = all.filter((t) => view.test(t) && matches(t, q));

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
      ) : <TicketTable tickets={rows} />}
    </section>
  );
}
