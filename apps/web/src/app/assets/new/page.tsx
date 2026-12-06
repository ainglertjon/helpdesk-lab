import Link from "next/link";
import { PRODUCT_LINES } from "@helpdesk-lab/shared";
import { createAssetAction } from "@/app/actions";
import { getDirectory, getReferences } from "@/lib/api";
import { label } from "@/components/badges";
import { ActionForm, Submit } from "@/components/action-form";
import { InstrumentIcon } from "@/components/icons";
import { RefInfo } from "@/components/ref-info";

export const dynamic = "force-dynamic";

export default async function NewAssetPage({ searchParams }: { searchParams: Promise<{ account?: string }> }) {
  const { account } = await searchParams;
  const [dir, refs] = await Promise.all([getDirectory(), getReferences()]);
  return (
    <section className="card" style={{ maxWidth: 820, width: "100%", justifySelf: "center" }}>
      <div className="page-head">
        <div className="page-title">
          <span className="tile tile-asset"><InstrumentIcon /></span>
          <div><div className="eyebrow">Instruments</div><h1>New Instrument</h1></div>
        </div>
      </div>
      {dir.accounts.length === 0 ? <div className="empty">Add an account first: <Link href="/accounts/new">New laboratory</Link>.</div> : (
        <ActionForm action={createAssetAction} className="card-body">
          <div className="form-section">Instrument</div>
          <div className="form-grid">
            <label className="full"><span><span className="req">*</span> Account</span>
              <select name="accountId" required defaultValue={account ?? ""}>
                <option value="" disabled>Choose a laboratory…</option>
                {dir.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </label>
            <label><span className="field-label">Product line<RefInfo field="asset.productLine" refs={refs} label="Product line" /></span>
              <select name="productLine" defaultValue="id_ast">{PRODUCT_LINES.map((p) => <option key={p} value={p}>{label(p)}</option>)}</select>
            </label>
            <label><span><span className="req">*</span> Model</span><input name="model" required maxLength={80} /></label>
            <label><span className="field-label"><span className="req">*</span>&nbsp;Serial number<RefInfo field="asset.serialNumber" refs={refs} label="Serial number" /></span>
              <input name="serialNumber" required maxLength={40} style={{ textTransform: "uppercase" }} />
            </label>
            <label><span className="field-label">UDI-DI<RefInfo field="asset.udiDi" refs={refs} label="UDI device identifier" /></span>
              <input name="udiDi" maxLength={40} placeholder="Device identifier from the label" />
            </label>
            <label className="full">Location in the lab<input name="location" maxLength={120} placeholder="e.g. Microbiology, bench 4" /></label>
          </div>
          <div className="form-section">Dates</div>
          <div className="form-grid">
            <label>Installed<input name="installedAt" type="date" /></label>
            <label>Warranty ends<input name="warrantyEnd" type="date" /></label>
          </div>
          <div className="btn-group" style={{ justifyContent: "flex-end", borderTop: "1px solid var(--line)", paddingTop: 12 }}>
            <Link href={account ? `/accounts/${account}` : "/assets"} className="btn">Cancel</Link>
            <Submit>Save</Submit>
          </div>
        </ActionForm>
      )}
    </section>
  );
}
