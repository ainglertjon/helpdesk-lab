import { PRIORITIES, TICKET_TYPES } from "@helpdesk-lab/shared";
import { createTicketAction } from "@/app/actions";

export const dynamic = "force-dynamic";

export default function NewTicketPage() {
  return (
    <>
      <h1>New ticket</h1>
      <form action={createTicketAction} className="card" style={{ maxWidth: 560 }}>
        <label>Subject<input id="subject" name="subject" required maxLength={200} /></label>
        <label>Requester email<input id="requester" name="requester" type="email" required placeholder="name@example.com" /></label>
        <div className="row">
          <label>Type
            <select id="type" name="type" defaultValue="question">
              {TICKET_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <label>Priority
            <select id="priority" name="priority" defaultValue="normal">
              {PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
        </div>
        <label>Aware since (optional)
          <input id="awareAt" name="awareAt" type="datetime-local" />
          <span className="muted">When the issue was first known. Clocks that start from awareness count from here.</span>
        </label>
        <button>Create ticket</button>
      </form>
    </>
  );
}
