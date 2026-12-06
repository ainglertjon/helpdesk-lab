import Link from "next/link";
import type { TicketDto } from "@/lib/api";
import { ClockPill, nextDue } from "./clock";
import { pad, PriorityBadge, relative, stateLabel } from "./badges";

const PRIORITY_RANK: Record<string, number> = { urgent: 0, high: 1, normal: 2, low: 3 };

/** Most urgent first: breached, then soonest due, then priority, then newest. */
export function sortByUrgency(tickets: TicketDto[]) {
  return tickets
    .map((t) => ({ t, due: nextDue(t.clocks), breached: t.clocks.some((c) => c.status === "breached") }))
    .sort((a, b) =>
      Number(b.breached) - Number(a.breached) ||
      (a.due ?? "9999").localeCompare(b.due ?? "9999") ||
      (PRIORITY_RANK[a.t.priority] ?? 9) - (PRIORITY_RANK[b.t.priority] ?? 9) ||
      b.t.number - a.t.number);
}

export function TicketTable({ tickets, hideAccount = false }: { tickets: TicketDto[]; hideAccount?: boolean }) {
  const now = Date.now();
  return (
    <div className="scroll">
      <table className="dt">
        <thead>
          <tr><th className="num">Number</th><th>Subject</th>{hideAccount ? null : <th>Account</th>}<th>Priority</th><th>Status</th><th>Next due</th><th>SLA</th></tr>
        </thead>
        <tbody>
          {sortByUrgency(tickets).map(({ t, due, breached }) => {
            const rel = due ? relative(due, now) : null;
            return (
              <tr key={t.id}>
                <td className="num" data-label="Number"><Link href={`/tickets/${t.id}`}>{pad(t.number)}</Link></td>
                <td className="subject" data-label="Subject">
                  <Link href={`/tickets/${t.id}`}>{t.subject}</Link>{t.assessment?.complaint === "complaint" ? <span className="flag">COMPLAINT</span> : null}
                  <div className="small muted">{t.contact?.name ?? t.requester}{t.asset ? ` · ${t.asset.serialNumber}` : ""}</div>
                </td>
                {hideAccount ? null : <td data-label="Account">{t.account ? <Link href={`/accounts/${t.account.id}`}>{t.account.name}</Link> : <span className="muted">—</span>}</td>}
                <td data-label="Priority"><PriorityBadge p={t.priority} /></td>
                <td data-label="Status">{stateLabel(t.state)}</td>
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
  );
}
