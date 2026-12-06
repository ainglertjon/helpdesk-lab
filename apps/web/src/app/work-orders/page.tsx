import Link from "next/link";
import { getSla, getWorkOrders, type WorkOrderDto } from "@/lib/api";
import { clockTone } from "@/components/clock";
import { WrenchIcon } from "@/components/icons";
import { WorkOrderTable } from "@/components/work-orders";

export const dynamic = "force-dynamic";

const DONE = new Set(["completed", "cancelled"]);
const VIEWS: Record<string, { label: string; test: (w: WorkOrderDto) => boolean }> = {
  open: { label: "All Open Work Orders", test: (w) => !DONE.has(w.status) },
  unscheduled: { label: "Needs Scheduling", test: (w) => !DONE.has(w.status) && (!w.technician || !w.scheduledStart) },
  in_field: { label: "In the Field", test: (w) => ["dispatched", "en_route", "on_site"].includes(w.status) },
  at_risk: { label: "At Risk or Breached", test: (w) => !DONE.has(w.status) && w.clocks.some((c) => clockTone(c) !== "") },
  done: { label: "Completed", test: (w) => w.status === "completed" },
  all: { label: "All Work Orders", test: () => true },
};

const PRIORITY_RANK: Record<string, number> = { urgent: 0, high: 1, normal: 2, low: 3 };

export default async function WorkOrdersPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const { view: v } = await searchParams;
  const key = v && v in VIEWS ? v : "open";
  const view = VIEWS[key]!;
  const [all, sla] = await Promise.all([getWorkOrders(), getSla()]);
  const rows = all.filter(view.test).sort((a, b) =>
    (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9) || (a.scheduledStart ?? "9").localeCompare(b.scheduledStart ?? "9"));

  return (
    <section className="card">
      <div className="page-head">
        <div className="page-title">
          <span className="tile tile-wo"><WrenchIcon /></span>
          <div><div className="eyebrow">Work Orders</div><h1>{view.label}</h1></div>
        </div>
        <div className="btn-group">
          <Link href="/dispatch" className="btn">Dispatch board</Link>
          <Link href="/work-orders/new" className="btn brand">New</Link>
        </div>
      </div>
      <div className="page-meta">{rows.length} {rows.length === 1 ? "item" : "items"} · Times in {sla.calendar.timeZone}</div>
      <nav className="views" aria-label="List views">
        {Object.entries(VIEWS).map(([k, x]) => <Link key={k} href={`/work-orders?view=${k}`} aria-current={k === key ? "page" : undefined}>{x.label}</Link>)}
      </nav>
      {rows.length ? <WorkOrderTable orders={rows} tz={sla.calendar.timeZone} /> : <div className="empty">No work orders in this view.</div>}
    </section>
  );
}
