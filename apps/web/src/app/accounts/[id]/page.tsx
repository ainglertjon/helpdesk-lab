import Link from "next/link";
import { notFound } from "next/navigation";
import { CONTACT_ROLES } from "@helpdesk-lab/shared";
import { getAccount, getReferences } from "@/lib/api";
import { createContactAction } from "@/app/actions";
import { AssetStatus, label, pad, TierBadge, Warranty } from "@/components/badges";
import { ActionForm, Submit } from "@/components/action-form";
import { BuildingIcon, PlusIcon } from "@/components/icons";
import { RefInfo } from "@/components/ref-info";
import { TicketTable } from "@/components/ticket-table";

export const dynamic = "force-dynamic";

export default async function AccountPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [a, refs] = await Promise.all([getAccount(id), getReferences()]);
  if (!a) notFound();
  const open = a.tickets.filter((t) => !["resolved", "closed", "cancelled"].includes(t.state));

  return (
    <>
      <section className="card">
        <div className="page-head">
          <div className="page-title">
            <span className="tile tile-account"><BuildingIcon /></span>
            <div><div className="eyebrow">Account</div><h1>{a.name}</h1></div>
          </div>
          <div className="btn-group">
            <Link href={`/assets/new?account=${a.id}`} className="btn">Add instrument</Link>
            <Link href={`/tickets/new?account=${a.id}`} className="btn brand"><PlusIcon />New ticket</Link>
          </div>
        </div>
        <dl className="highlights">
          <div><dt>Type</dt><dd>{label(a.labType)}</dd></div>
          <div><dt>Tier</dt><dd><TierBadge tier={a.tier} /></dd></div>
          <div><dt><span className="field-label">CLIA number<RefInfo field="account.cliaNumber" refs={refs} label="CLIA number" /></span></dt><dd>{a.cliaNumber ?? "—"}</dd></div>
          <div><dt>Phone</dt><dd>{a.phone ? <a href={`tel:${a.phone}`}>{a.phone}</a> : "—"}</dd></div>
          <div><dt>Location</dt><dd>{[a.city, a.region].filter(Boolean).join(", ") || "—"}</dd></div>
          <div><dt>Open tickets</dt><dd>{open.length}</dd></div>
        </dl>
        {a.notes ? <p className="page-meta" style={{ whiteSpace: "pre-wrap" }}>{a.notes}</p> : null}
      </section>

      <div className="related">
        <section className="card">
          <div className="card-head"><h2>Tickets ({a.tickets.length})</h2></div>
          {a.tickets.length ? <TicketTable tickets={a.tickets} hideAccount /> : <div className="empty">No tickets for this lab.</div>}
        </section>

        <section className="card">
          <div className="card-head"><h2>Instruments ({a.assets.length})</h2><Link href={`/assets/new?account=${a.id}`} className="small">Add</Link></div>
          {a.assets.length ? (
            <div className="scroll">
              <table className="dt">
                <thead><tr><th>Serial number</th><th>Model</th><th>Product line</th><th>Location</th><th>Status</th><th>Warranty</th></tr></thead>
                <tbody>
                  {a.assets.map((s) => (
                    <tr key={s.id}>
                      <td className="subject" data-label="Serial"><Link href={`/assets/${s.id}`}>{s.serialNumber}</Link></td>
                      <td data-label="Model">{s.model}</td>
                      <td data-label="Product line">{label(s.productLine)}</td>
                      <td data-label="Location">{s.location ?? "—"}</td>
                      <td data-label="Status"><AssetStatus status={s.status} /></td>
                      <td data-label="Warranty"><Warranty end={s.warrantyEnd} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <div className="empty">No instruments recorded.</div>}
        </section>

        <section className="card">
          <div className="card-head"><h2>Contacts ({a.contacts.length})</h2></div>
          {a.contacts.length ? (
            <div className="scroll">
              <table className="dt">
                <thead><tr><th>Name</th><th>Role</th><th>Email</th><th>Phone</th></tr></thead>
                <tbody>
                  {a.contacts.map((c) => (
                    <tr key={c.id}>
                      <td className="subject" data-label="Name"><b>{c.name}</b></td>
                      <td data-label="Role">{label(c.role)}</td>
                      <td data-label="Email"><a href={`mailto:${c.email}`}>{c.email}</a></td>
                      <td data-label="Phone">{c.phone ? <a href={`tel:${c.phone}`}>{c.phone}</a> : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <div className="empty">No contacts yet.</div>}
          <details className="add">
            <summary>+ Add contact</summary>
            <ActionForm action={createContactAction} className="card-body" >
              <input type="hidden" name="accountId" value={a.id} />
              <div className="form-grid" style={{ paddingTop: 12 }}>
                <label><span><span className="req">*</span> Name</span><input name="name" required maxLength={120} /></label>
                <label><span className="field-label">Role<RefInfo field="contact.role" refs={refs} label="Contact role" /></span>
                  <select name="role" defaultValue="medical_technologist">{CONTACT_ROLES.map((r) => <option key={r} value={r}>{label(r)}</option>)}</select>
                </label>
                <label><span><span className="req">*</span> Email</span><input name="email" type="email" required /></label>
                <label>Phone<input name="phone" type="tel" maxLength={40} /></label>
              </div>
              <div className="btn-group" style={{ justifyContent: "flex-end" }}><Submit>Add contact</Submit></div>
            </ActionForm>
          </details>
        </section>
      </div>
      <p className="small muted" style={{ margin: 0 }}>Account {pad(a.number)}</p>
    </>
  );
}
