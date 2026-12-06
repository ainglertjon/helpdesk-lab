import Link from "next/link";
import { PRIORITIES, TICKET_TYPES } from "@helpdesk-lab/shared";
import { createTicketAction } from "@/app/actions";
import { getDirectory, getReferences } from "@/lib/api";
import { label } from "@/components/badges";
import { ActionForm, Submit } from "@/components/action-form";
import { PlusIcon } from "@/components/icons";
import { RefInfo } from "@/components/ref-info";
import { LinkPickers } from "@/components/link-pickers";
import { TzField } from "@/components/tz-field";

export const dynamic = "force-dynamic";

export default async function NewTicketPage({ searchParams }: { searchParams: Promise<{ account?: string; asset?: string; contact?: string }> }) {
  const q = await searchParams;
  const [dir, refs] = await Promise.all([getDirectory(), getReferences()]);
  // Pre-select from ?asset= or ?contact= by deriving the account too.
  const account = q.account ?? dir.assets.find((a) => a.id === q.asset)?.accountId ?? dir.contacts.find((c) => c.id === q.contact)?.accountId ?? "";

  return (
    <section className="card" style={{ maxWidth: 820, width: "100%", justifySelf: "center" }}>
      <div className="page-head">
        <div className="page-title">
          <span className="tile tile-new"><PlusIcon /></span>
          <div><div className="eyebrow">Tickets</div><h1>New Ticket</h1></div>
        </div>
      </div>
      <ActionForm action={createTicketAction} className="card-body">
        <div className="form-section">Customer</div>
        <LinkPickers
          dir={dir}
          initial={{ accountId: account, contactId: q.contact ?? "", assetId: q.asset ?? "" }}
          infoContact={<RefInfo field="ticket.contact" refs={refs} label="Contact on the ticket" />}
          infoAsset={<RefInfo field="ticket.asset" refs={refs} label="Instrument on the ticket" />}
        />
        <div className="form-grid">
          <label className="full">Requester email (if not a saved contact)
            <input id="requester" name="requester" type="email" placeholder="name@example.com" />
          </label>
        </div>

        <div className="form-section">Ticket Information</div>
        <div className="form-grid">
          <label className="full"><span><span className="req">*</span> Subject</span><input id="subject" name="subject" required maxLength={200} /></label>
          <label><span className="field-label">Type<RefInfo field="ticket.type" refs={refs} label="Ticket type" /></span>
            <select id="type" name="type" defaultValue="question">{TICKET_TYPES.map((t) => <option key={t} value={t}>{label(t)}</option>)}</select>
          </label>
          <label><span className="field-label">Priority<RefInfo field="ticket.priority" refs={refs} label="Priority" /></span>
            <select id="priority" name="priority" defaultValue="normal">{PRIORITIES.map((p) => <option key={p} value={p}>{label(p)}</option>)}</select>
          </label>
        </div>

        <TzField />
        <div className="form-section">Timing</div>
        <div className="form-grid">
          <label><span className="field-label">Aware since (optional)<RefInfo field="ticket.awareAt" refs={refs} label="Awareness date" /></span>
            <input id="awareAt" name="awareAt" type="datetime-local" />
            <span className="hint">When anyone in the company first learned of the issue. Reporting clocks count from here.</span>
          </label>
        </div>
        <div className="btn-group" style={{ justifyContent: "flex-end", borderTop: "1px solid var(--line)", paddingTop: 12 }}>
          <Link href="/" className="btn">Cancel</Link>
          <Submit>Save</Submit>
        </div>
      </ActionForm>
    </section>
  );
}
