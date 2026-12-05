import Link from "next/link";
import { PRIORITIES, TICKET_TYPES } from "@helpdesk-lab/shared";
import { createTicketAction } from "@/app/actions";
import { typeLabel } from "@/components/badges";
import { PlusIcon } from "@/components/icons";

export const dynamic = "force-dynamic";

export default function NewTicketPage() {
  return (
    <section className="card" style={{ maxWidth: 820, width: "100%", justifySelf: "center" }}>
      <div className="page-head">
        <div className="page-title">
          <span className="tile tile-new"><PlusIcon /></span>
          <div><div className="eyebrow">Tickets</div><h1>New Ticket</h1></div>
        </div>
      </div>
      <form action={createTicketAction} className="card-body">
        <div className="form-section">Ticket Information</div>
        <div className="form-grid">
          <label className="full"><span><span className="req">*</span> Subject</span><input id="subject" name="subject" required maxLength={200} /></label>
          <label className="full"><span><span className="req">*</span> Requester email</span><input id="requester" name="requester" type="email" required placeholder="name@example.com" /></label>
          <label>Type
            <select id="type" name="type" defaultValue="question">
              {TICKET_TYPES.map((t) => <option key={t} value={t}>{typeLabel(t)}</option>)}
            </select>
          </label>
          <label>Priority
            <select id="priority" name="priority" defaultValue="normal">
              {PRIORITIES.map((p) => <option key={p} value={p}>{typeLabel(p)}</option>)}
            </select>
          </label>
        </div>
        <div className="form-section">Timing</div>
        <div className="form-grid">
          <label>Aware since (optional)
            <input id="awareAt" name="awareAt" type="datetime-local" />
            <span className="hint">When the issue was first known. Clocks that start from awareness count from here.</span>
          </label>
        </div>
        <div className="btn-group" style={{ justifyContent: "flex-end", borderTop: "1px solid var(--line)", paddingTop: 12 }}>
          <Link href="/" className="btn">Cancel</Link>
          <button className="brand">Save</button>
        </div>
      </form>
    </section>
  );
}
