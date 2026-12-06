import Link from "next/link";
import { getAssets } from "@/lib/api";
import { AssetStatus, label, Warranty } from "@/components/badges";
import { InstrumentIcon, PlusIcon } from "@/components/icons";

export const dynamic = "force-dynamic";

const ORDER: Record<string, number> = { down: 0, degraded: 1, in_service: 2, decommissioned: 3 };

export default async function AssetsPage() {
  const assets = (await getAssets()).sort((a, b) => (ORDER[a.status] ?? 9) - (ORDER[b.status] ?? 9));
  return (
    <section className="card">
      <div className="page-head">
        <div className="page-title">
          <span className="tile tile-asset"><InstrumentIcon /></span>
          <div><div className="eyebrow">Instruments</div><h1>Installed Base</h1></div>
        </div>
        <Link href="/assets/new" className="btn brand"><PlusIcon />New</Link>
      </div>
      <div className="page-meta">{assets.length} {assets.length === 1 ? "item" : "items"} · Down and degraded first</div>
      {assets.length === 0 ? <div className="empty">No instruments yet.</div> : (
        <div className="scroll">
          <table className="dt">
            <thead><tr><th>Serial number</th><th>Model</th><th>Product line</th><th>Account</th><th>Status</th><th>Warranty</th></tr></thead>
            <tbody>
              {assets.map((s) => (
                <tr key={s.id}>
                  <td className="subject" data-label="Serial"><Link href={`/assets/${s.id}`}>{s.serialNumber}</Link>{s.location ? <div className="small muted">{s.location}</div> : null}</td>
                  <td data-label="Model">{s.model}</td>
                  <td data-label="Product line">{label(s.productLine)}</td>
                  <td data-label="Account"><Link href={`/accounts/${s.account.id}`}>{s.account.name}</Link></td>
                  <td data-label="Status"><AssetStatus status={s.status} /></td>
                  <td data-label="Warranty"><Warranty end={s.warrantyEnd} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
