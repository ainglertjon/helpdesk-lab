import Link from "next/link";
import { PRIORITIES, WORK_ORDER_TYPES } from "@helpdesk-lab/shared";
import { createWorkOrderAction } from "@/app/actions";
import { getDirectory, getReferences, getTicket } from "@/lib/api";
import { label, pad } from "@/components/badges";
import { ActionForm, Submit } from "@/components/action-form";
import { WrenchIcon } from "@/components/icons";
import { RefInfo } from "@/components/ref-info";
import { LinkPickers } from "@/components/link-pickers";

export const dynamic = "force-dynamic";

export default async function NewWorkOrderPage({ searchParams }: { searchParams: Promise<{ ticket?: string; asset?: string; account?: string }> }) {
  const q = await searchParams;
  const [dir, refs, ticket] = await Promise.all([getDirectory(), getReferences(), q.ticket ? getTicket(q.ticket) : Promise.resolve(null)]);
  const assetId = q.asset ?? ticket?.asset?.id ?? "";
  const accountId = q.account ?? ticket?.account?.id ?? dir.assets.find((a) => a.id === assetId)?.accountId ?? "";

  return (
    <section className="card" style={{ maxWidth: 820, width: "100%", justifySelf: "center" }}>
      <div className="page-head">
        <div className="page-title">
          <span className="tile tile-wo"><WrenchIcon /></span>
          <div><div className="eyebrow">Work Orders</div><h1>New Work Order</h1></div>
        </div>
      </div>
      <ActionForm action={createWorkOrderAction} className="card-body">
        {ticket ? (
          <>
            <input type="hidden" name="ticketId" value={ticket.id} />
            <p className="banner" style={{ margin: 0 }}>From ticket <Link href={`/tickets/${ticket.id}`}>{pad(ticket.number)} · {ticket.subject}</Link></p>
          </>
        ) : null}
        <div className="form-section">Where</div>
        <LinkPickers dir={dir} initial={{ accountId, contactId: "", assetId }} showContact={false} />
        <div className="form-section">Work</div>
        <div className="form-grid">
          <label className="full"><span><span className="req">*</span> Summary</span><input name="summary" required minLength={3} maxLength={200} placeholder="What needs doing on site?" /></label>
          <label><span className="field-label">Type<RefInfo field="workOrder.type" refs={refs} label="Work order type" /></span>
            <select name="type" defaultValue="repair">{WORK_ORDER_TYPES.map((t) => <option key={t} value={t}>{label(t)}</option>)}</select>
          </label>
          <label>Priority
            <select name="priority" defaultValue={ticket?.priority ?? "normal"}>{PRIORITIES.map((p) => <option key={p} value={p}>{label(p)}</option>)}</select>
          </label>
        </div>
        <div className="btn-group" style={{ justifyContent: "flex-end", borderTop: "1px solid var(--line)", paddingTop: 12 }}>
          <Link href={ticket ? `/tickets/${ticket.id}` : "/work-orders"} className="btn">Cancel</Link>
          <Submit>Save</Submit>
        </div>
      </ActionForm>
    </section>
  );
}
