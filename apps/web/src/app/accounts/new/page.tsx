import Link from "next/link";
import { ACCOUNT_TIERS, LAB_TYPES } from "@helpdesk-lab/shared";
import { createAccountAction } from "@/app/actions";
import { getReferences } from "@/lib/api";
import { label } from "@/components/badges";
import { ActionForm, Submit } from "@/components/action-form";
import { BuildingIcon } from "@/components/icons";
import { RefInfo } from "@/components/ref-info";

export const dynamic = "force-dynamic";

export default async function NewAccountPage() {
  const refs = await getReferences();
  return (
    <section className="card" style={{ maxWidth: 820, width: "100%", justifySelf: "center" }}>
      <div className="page-head">
        <div className="page-title">
          <span className="tile tile-account"><BuildingIcon /></span>
          <div><div className="eyebrow">Accounts</div><h1>New Laboratory</h1></div>
        </div>
      </div>
      <ActionForm action={createAccountAction} className="card-body">
        <div className="form-section">Account Information</div>
        <div className="form-grid">
          <label className="full"><span><span className="req">*</span> Laboratory name</span><input name="name" required maxLength={160} /></label>
          <label>Laboratory type
            <select name="labType" defaultValue="hospital_lab">{LAB_TYPES.map((t) => <option key={t} value={t}>{label(t)}</option>)}</select>
          </label>
          <label>Service tier
            <select name="tier" defaultValue="standard">{ACCOUNT_TIERS.map((t) => <option key={t} value={t}>{label(t)}</option>)}</select>
            <span className="hint">Tier can select a faster SLA policy (see Settings).</span>
          </label>
          <label><span className="field-label">CLIA number<RefInfo field="account.cliaNumber" refs={refs} label="CLIA number" /></span>
            <input name="cliaNumber" maxLength={10} placeholder="10 characters, e.g. 99D0000000" style={{ textTransform: "uppercase" }} />
          </label>
          <label>Phone<input name="phone" type="tel" maxLength={40} /></label>
          <label>City<input name="city" maxLength={80} /></label>
          <label>State / region<input name="region" maxLength={80} /></label>
          <label className="full">Notes<textarea name="notes" maxLength={2000} /></label>
        </div>
        <div className="btn-group" style={{ justifyContent: "flex-end", borderTop: "1px solid var(--line)", paddingTop: 12 }}>
          <Link href="/accounts" className="btn">Cancel</Link>
          <Submit>Save</Submit>
        </div>
      </ActionForm>
    </section>
  );
}
