import { notFound } from "next/navigation";
import { PRIORITIES, STATE_LABELS, TICKET_STATES, type TicketState } from "@helpdesk-lab/shared";
import { ApiError, getTicket, type EventDto } from "@/lib/api";
import { ClockCard } from "@/components/clock";
import { ticketAction } from "@/app/actions";

export const dynamic = "force-dynamic";

function describe(e: EventDto): string {
  const d = e.detail ?? {};
  switch (e.type) {
    case "created": return "Ticket created";
    case "reply_sent": return "Reply sent to requester";
    case "note_added": return "Internal note";
    case "workaround_recorded": return "Workaround recorded";
    case "state_changed": return `State: ${STATE_LABELS[d.from as TicketState] ?? d.from} → ${STATE_LABELS[d.to as TicketState] ?? d.to}`;
    case "priority_changed": return `Priority: ${String(d.from)} → ${String(d.to)}`;
    default: return e.type;
  }
}

export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getTicket(id).catch((e) => { if (e instanceof ApiError) return null; throw e; });
  if (!t) notFound();
  const act = ticketAction.bind(null, t.id);

  return (
    <>
      <div>
        <h1>#{t.number} {t.subject}</h1>
        <p className="muted">
          {t.requester} · {t.type} · {t.priority} · {STATE_LABELS[t.state as TicketState] ?? t.state} · created {new Date(t.createdAt).toLocaleString()}
          {t.awareAt ? ` · aware ${new Date(t.awareAt).toLocaleString()}` : ""}
        </p>
      </div>

      <section className="card">
        <h2>Clocks</h2>
        {t.clocks.length === 0 ? <p className="muted">No SLA policy matches this ticket.</p> : (
          <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
            {t.clocks.map((c) => <ClockCard key={c.key} c={c} />)}
          </div>
        )}
      </section>

      <div className="grid2">
        <section className="card">
          <h2>History</h2>
          <ul className="timeline">
            {[...t.events].reverse().map((e) => (
              <li key={e.id}>
                <b>{describe(e)}</b>
                {e.body ? <span>{e.body}</span> : null}
                <span className="muted">{new Date(e.at).toLocaleString()} · {e.actor}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="card">
          <h2>Act</h2>
          <form action={act}>
            <input type="hidden" name="kind" value="reply" />
            <label>Reply to requester<textarea id="reply-body" name="body" required /></label>
            <button>Send reply</button>
          </form>
          <form action={act}>
            <input type="hidden" name="kind" value="note" />
            <label>Internal note<textarea id="note-body" name="body" required /></label>
            <button className="ghost">Add note</button>
          </form>
          <form action={act}>
            <input type="hidden" name="kind" value="workaround" />
            <label>Workaround<textarea id="workaround-body" name="body" required /></label>
            <button className="ghost">Record workaround</button>
          </form>
          <form action={act} className="row">
            <input type="hidden" name="kind" value="state" />
            <label>State
              <select id="state" name="to" defaultValue={t.state}>
                {TICKET_STATES.map((s) => <option key={s} value={s}>{STATE_LABELS[s]}</option>)}
              </select>
            </label>
            <button className="ghost">Change state</button>
          </form>
          <form action={act} className="row">
            <input type="hidden" name="kind" value="priority" />
            <label>Priority
              <select id="priority" name="to" defaultValue={t.priority}>
                {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>
            <button className="ghost">Change priority</button>
          </form>
        </section>
      </div>
    </>
  );
}
