import Link from "next/link";
import { STATE_LABELS, type TicketState } from "@helpdesk-lab/shared";
import { getTickets } from "@/lib/api";
import { ClockPill } from "@/components/clock";

export const dynamic = "force-dynamic";

export default async function TicketsPage() {
  const tickets = await getTickets();
  return (
    <>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1>Tickets</h1>
        <Link href="/tickets/new">New ticket</Link>
      </div>
      <div className="card scroll">
        {tickets.length === 0 ? (
          <p className="muted">No tickets yet. Create one, or run <code>npm run db:seed</code> for sample data.</p>
        ) : (
          <table>
            <thead>
              <tr><th>#</th><th>Subject</th><th>Type</th><th>Priority</th><th>State</th><th>Clocks</th></tr>
            </thead>
            <tbody>
              {tickets.map((t) => (
                <tr key={t.id}>
                  <td>{t.number}</td>
                  <td><Link href={`/tickets/${t.id}`}>{t.subject}</Link><div className="muted">{t.requester}</div></td>
                  <td>{t.type}</td>
                  <td>{t.priority}</td>
                  <td>{STATE_LABELS[t.state as TicketState] ?? t.state}</td>
                  <td><div className="clocks">{t.clocks.map((c) => <ClockPill key={c.key} c={c} />)}</div></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
