import Link from "next/link";
import { notFound } from "next/navigation";
import { ASSET_STATUSES } from "@helpdesk-lab/shared";
import { getAsset, getReferences, getSla, getWorkOrders } from "@/lib/api";
import { WorkOrderTable } from "@/components/work-orders";
import { assetStatusAction } from "@/app/actions";
import { AssetStatus, label, TierBadge, Warranty } from "@/components/badges";
import { InstrumentIcon, PlusIcon } from "@/components/icons";
import { RefInfo } from "@/components/ref-info";
import { TicketTable } from "@/components/ticket-table";

export const dynamic = "force-dynamic";

const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium", timeZone: "UTC" }) : "—");

export default async function AssetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [s, refs, workOrders, sla] = await Promise.all([getAsset(id), getReferences(), getWorkOrders({ assetId: id }), getSla()]);
  if (!s) notFound();
  const setStatus = assetStatusAction.bind(null, s.id);

  return (
    <>
      <section className="card">
        <div className="page-head">
          <div className="page-title">
            <span className="tile tile-asset"><InstrumentIcon /></span>
            <div><div className="eyebrow">Instrument · {label(s.productLine)}</div><h1>{s.model} · {s.serialNumber}</h1></div>
          </div>
          <Link href={`/tickets/new?asset=${s.id}`} className="btn brand"><PlusIcon />New ticket</Link>
        </div>
        <dl className="highlights">
          <div><dt>Account</dt><dd><Link href={`/accounts/${s.account.id}`}>{s.account.name}</Link> <TierBadge tier={s.account.tier} /></dd></div>
          <div><dt><span className="field-label">Status<RefInfo field="asset.status" refs={refs} label="Instrument status" /></span></dt><dd><AssetStatus status={s.status} /></dd></div>
          <div><dt>Location</dt><dd>{s.location ?? "—"}</dd></div>
          <div><dt>Warranty</dt><dd><Warranty end={s.warrantyEnd} /></dd></div>
        </dl>
      </section>

      <div className="two-col">
        <section className="card">
          <div className="card-head"><h2>Details</h2></div>
          <div className="card-body">
            <dl className="fields">
              <div><dt>Product line</dt><dd>{label(s.productLine)}</dd></div>
              <div><dt>Model</dt><dd>{s.model}</dd></div>
              <div><dt><span className="field-label">Serial number<RefInfo field="asset.serialNumber" refs={refs} label="Serial number" /></span></dt><dd>{s.serialNumber}</dd></div>
              <div><dt><span className="field-label">UDI-DI<RefInfo field="asset.udiDi" refs={refs} label="UDI device identifier" /></span></dt><dd>{s.udiDi ?? "—"}</dd></div>
              <div><dt>Installed</dt><dd>{date(s.installedAt)}</dd></div>
              <div><dt>Warranty ends</dt><dd>{date(s.warrantyEnd)}</dd></div>
            </dl>
            <form action={setStatus} className="inline-form">
              <label>Status
                <select name="status" defaultValue={s.status}>{ASSET_STATUSES.map((v) => <option key={v} value={v}>{label(v)}</option>)}</select>
              </label>
              <button>Save</button>
            </form>
          </div>
        </section>
        <section className="card">
          <div className="card-head"><h2>Service History ({s.tickets.length})</h2></div>
          {s.tickets.length ? <TicketTable tickets={s.tickets} hideAccount /> : <div className="empty">No tickets for this instrument yet.</div>}
          <div className="card-head"><h2>Field Service ({workOrders.length})</h2><Link href={`/work-orders/new?asset=${s.id}`} className="small">New work order</Link></div>
          {workOrders.length ? <WorkOrderTable orders={workOrders} tz={sla.calendar.timeZone} hideAccount /> : <div className="empty">No work orders for this instrument.</div>}
        </section>
      </div>
    </>
  );
}
