import Link from "next/link";
import type { WorkOrderDto } from "@/lib/api";
import { label, pad, PriorityBadge } from "./badges";
import { ClockPill } from "./clock";

/** Times on dispatch screens are shown in the service calendar's zone, so the whole team sees the same schedule. */
export function svcTime(iso: string | null, tz: string, opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) {
  return iso ? new Date(iso).toLocaleString("en-US", { ...opts, timeZone: tz }) : "—";
}

export const woNumber = (n: number) => `WO-${pad(n)}`;

export function WoStatus({ status }: { status: string }) {
  const cls = status === "completed" ? "s-met" : status === "cancelled" ? "s-cancelled" : status === "new" ? "s-warn" : status === "on_site" ? "s-running" : "";
  return <span className={`pill ${cls} wo-${status}`}>{label(status)}</span>;
}

export function WorkOrderTable({ orders, tz, hideAccount = false }: { orders: WorkOrderDto[]; tz: string; hideAccount?: boolean }) {
  return (
    <div className="scroll">
      <table className="dt">
        <thead>
          <tr><th className="num">Number</th><th>Summary</th>{hideAccount ? null : <th>Account</th>}<th>Priority</th><th>Status</th><th>Technician</th><th>Scheduled</th><th>SLA</th></tr>
        </thead>
        <tbody>
          {orders.map((w) => (
            <tr key={w.id}>
              <td className="num" data-label="Number"><Link href={`/work-orders/${w.id}`}>{woNumber(w.number)}</Link></td>
              <td className="subject" data-label="Summary">
                <Link href={`/work-orders/${w.id}`}>{w.summary}</Link>
                <div className="small muted">{label(w.type)}{w.asset ? ` · ${w.asset.serialNumber}` : ""}</div>
              </td>
              {hideAccount ? null : <td data-label="Account"><Link href={`/accounts/${w.account.id}`}>{w.account.name}</Link></td>}
              <td data-label="Priority"><PriorityBadge p={w.priority} /></td>
              <td data-label="Status"><WoStatus status={w.status} /></td>
              <td data-label="Technician">{w.technician?.name ?? <span className="muted">Unassigned</span>}{w.skillGap ? <span className="flag" title="Not trained on this product line">SKILL</span> : null}</td>
              <td data-label="Scheduled">{svcTime(w.scheduledStart, tz)}</td>
              <td data-label="SLA"><div className="clocks">{w.clocks.map((c) => <ClockPill key={c.key} c={c} />)}</div></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
