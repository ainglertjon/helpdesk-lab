import Link from "next/link";
import { getContacts } from "@/lib/api";
import { label } from "@/components/badges";
import { PersonIcon } from "@/components/icons";

export const dynamic = "force-dynamic";

export default async function ContactsPage() {
  const contacts = await getContacts();
  return (
    <section className="card">
      <div className="page-head">
        <div className="page-title">
          <span className="tile tile-contact"><PersonIcon /></span>
          <div><div className="eyebrow">Contacts</div><h1>All Contacts</h1></div>
        </div>
      </div>
      <div className="page-meta">{contacts.length} {contacts.length === 1 ? "item" : "items"} · Add contacts from a lab's account page</div>
      {contacts.length === 0 ? <div className="empty">No contacts yet.</div> : (
        <div className="scroll">
          <table className="dt">
            <thead><tr><th>Name</th><th>Account</th><th>Role</th><th>Email</th><th>Phone</th></tr></thead>
            <tbody>
              {contacts.map((c) => (
                <tr key={c.id}>
                  <td className="subject" data-label="Name"><b>{c.name}</b></td>
                  <td data-label="Account"><Link href={`/accounts/${c.account.id}`}>{c.account.name}</Link></td>
                  <td data-label="Role">{label(c.role)}</td>
                  <td data-label="Email"><a href={`mailto:${c.email}`}>{c.email}</a></td>
                  <td data-label="Phone">{c.phone ? <a href={`tel:${c.phone}`}>{c.phone}</a> : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
