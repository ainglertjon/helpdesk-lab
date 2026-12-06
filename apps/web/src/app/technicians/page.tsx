import { PRODUCT_LINES } from "@helpdesk-lab/shared";
import { getTechnicians } from "@/lib/api";
import { createTechnicianAction, technicianActiveAction } from "@/app/actions";
import { ActionForm, Submit } from "@/components/action-form";
import { label } from "@/components/badges";
import { PersonIcon } from "@/components/icons";

export const dynamic = "force-dynamic";

export default async function TechniciansPage() {
  const techs = await getTechnicians();
  return (
    <>
      <section className="card">
        <div className="page-head">
          <div className="page-title">
            <span className="tile tile-wo"><PersonIcon /></span>
            <div><div className="eyebrow">Dispatch</div><h1>Field Technicians</h1></div>
          </div>
        </div>
        {techs.length === 0 ? <div className="empty">No technicians yet.</div> : (
          <div className="scroll">
            <table className="dt">
              <thead><tr><th>Name</th><th>Region</th><th>Trained on</th><th>Contact</th><th>Status</th></tr></thead>
              <tbody>
                {techs.map((t) => (
                  <tr key={t.id}>
                    <td className="subject" data-label="Name"><b>{t.name}</b></td>
                    <td data-label="Region">{t.region ?? "—"}</td>
                    <td data-label="Trained on">{t.skills.map(label).join(", ") || "—"}</td>
                    <td data-label="Contact"><a href={`mailto:${t.email}`}>{t.email}</a>{t.phone ? <> · <a href={`tel:${t.phone}`}>{t.phone}</a></> : null}</td>
                    <td data-label="Status">
                      <form action={technicianActiveAction.bind(null, t.id, !t.active)} style={{ display: "inline" }}>
                        <span className={t.active ? "status-in_service" : "muted"}>{t.active ? "Active" : "Inactive"}</span>{" "}
                        <button className="link">{t.active ? "Deactivate" : "Activate"}</button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card">
        <div className="card-head"><h2>Add Technician</h2></div>
        <ActionForm action={createTechnicianAction} className="card-body">
          <div className="form-grid">
            <label><span><span className="req">*</span> Name</span><input name="name" required maxLength={120} /></label>
            <label><span><span className="req">*</span> Email</span><input name="email" type="email" required /></label>
            <label>Phone<input name="phone" type="tel" maxLength={40} /></label>
            <label>Region<input name="region" maxLength={80} placeholder="e.g. CO / WY" /></label>
          </div>
          <fieldset className="skills">
            <legend>Trained on</legend>
            {PRODUCT_LINES.map((p) => <label key={p} className="check"><input type="checkbox" name="skills" value={p} /> {label(p)}</label>)}
          </fieldset>
          <Submit>Add technician</Submit>
        </ActionForm>
      </section>
    </>
  );
}
