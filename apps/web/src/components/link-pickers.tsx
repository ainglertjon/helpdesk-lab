"use client";
// Account → contact → instrument pickers. Picking an account narrows the other two lists;
// picking a contact or instrument fills in its account. The API re-checks that they match.
import { useState, type ReactNode } from "react";
import type { Directory } from "@/lib/api";
import { label } from "./badges";

type Links = { accountId: string; contactId: string; assetId: string };

export function LinkPickers({ dir, initial, infoContact, infoAsset, showContact = true }: {
  dir: Directory; initial: Links; showContact?: boolean;
  /** Optional ⓘ popups (rendered on the server) for the contact and instrument fields. */
  infoContact?: ReactNode; infoAsset?: ReactNode;
}) {
  const [v, setV] = useState<Links>(initial);
  const contacts = v.accountId ? dir.contacts.filter((c) => c.accountId === v.accountId) : dir.contacts;
  const assets = v.accountId ? dir.assets.filter((a) => a.accountId === v.accountId) : dir.assets;
  const accountName = (id: string) => dir.accounts.find((a) => a.id === id)?.name ?? "";

  return (
    <div className="form-grid">
      <label className="full">Account
        <select name="accountId" value={v.accountId} onChange={(e) => setV({ accountId: e.target.value, contactId: "", assetId: "" })}>
          <option value="">— None —</option>
          {dir.accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({label(a.tier)})</option>)}
        </select>
      </label>
      {showContact ? <label><span className="field-label">Contact{infoContact}</span>
        <select name="contactId" value={v.contactId} onChange={(e) => {
          const c = dir.contacts.find((x) => x.id === e.target.value);
          setV({ ...v, contactId: e.target.value, accountId: c?.accountId ?? v.accountId });
        }}>
          <option value="">— None —</option>
          {contacts.map((c) => <option key={c.id} value={c.id}>{c.name}{v.accountId ? "" : ` · ${accountName(c.accountId)}`}</option>)}
        </select>
      </label> : null}
      <label><span className="field-label">Instrument{infoAsset}</span>
        <select name="assetId" value={v.assetId} onChange={(e) => {
          const a = dir.assets.find((x) => x.id === e.target.value);
          setV({ ...v, assetId: e.target.value, accountId: a?.accountId ?? v.accountId });
        }}>
          <option value="">— None —</option>
          {assets.map((a) => <option key={a.id} value={a.id}>{a.serialNumber} · {a.model}{v.accountId ? "" : ` · ${accountName(a.accountId)}`}</option>)}
        </select>
      </label>
    </div>
  );
}
