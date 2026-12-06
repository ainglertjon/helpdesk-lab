import Link from "next/link";
import { getAccounts } from "@/lib/api";
import { label, TierBadge } from "@/components/badges";
import { BuildingIcon, PlusIcon } from "@/components/icons";

export const dynamic = "force-dynamic";

export default async function AccountsPage() {
  const accounts = await getAccounts();
  return (
    <section className="card">
      <div className="page-head">
        <div className="page-title">
          <span className="tile tile-account"><BuildingIcon /></span>
          <div><div className="eyebrow">Accounts</div><h1>All Laboratories</h1></div>
        </div>
        <Link href="/accounts/new" className="btn brand"><PlusIcon />New</Link>
      </div>
      <div className="page-meta">{accounts.length} {accounts.length === 1 ? "item" : "items"} · Sorted by name</div>
      {accounts.length === 0 ? <div className="empty">No accounts yet. <Link href="/accounts/new">Add the first lab</Link>.</div> : (
        <div className="scroll">
          <table className="dt">
            <thead><tr><th>Account</th><th>Type</th><th>Tier</th><th>Location</th><th>Contacts</th><th>Instruments</th><th>Open tickets</th></tr></thead>
            <tbody>
              {accounts.map((a) => (
                <tr key={a.id}>
                  <td className="subject" data-label="Account"><Link href={`/accounts/${a.id}`}>{a.name}</Link>{a.cliaNumber ? <div className="small muted">CLIA {a.cliaNumber}</div> : null}</td>
                  <td data-label="Type">{label(a.labType)}</td>
                  <td data-label="Tier"><TierBadge tier={a.tier} /></td>
                  <td data-label="Location">{[a.city, a.region].filter(Boolean).join(", ") || "—"}</td>
                  <td data-label="Contacts">{a.contactCount}</td>
                  <td data-label="Instruments">{a.assetCount}</td>
                  <td data-label="Open tickets">{a.openTicketCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
