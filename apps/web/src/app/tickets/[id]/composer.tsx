"use client";
import { useState } from "react";
import { useFormStatus } from "react-dom";

const TABS = [
  { kind: "reply", label: "Reply", placeholder: "Write a reply to the requester…", button: "Send reply" },
  { kind: "note", label: "Internal note", placeholder: "Only agents see notes.", button: "Save note" },
  { kind: "workaround", label: "Workaround", placeholder: "Describe the workaround or plan. This stops workaround clocks.", button: "Record workaround" },
] as const;

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return <button className="brand" disabled={pending}>{pending ? "Saving…" : label}</button>;
}

export function Composer({ action }: { action: (form: FormData) => Promise<void> }) {
  const [kind, setKind] = useState<(typeof TABS)[number]["kind"]>("reply");
  const tab = TABS.find((t) => t.kind === kind)!;
  return (
    <>
      <div className="tabs" role="tablist" aria-label="Compose">
        {TABS.map((t) => (
          <button key={t.kind} type="button" role="tab" aria-selected={t.kind === kind} onClick={() => setKind(t.kind)}>{t.label}</button>
        ))}
      </div>
      <form action={action} className="composer">
        <input type="hidden" name="kind" value={kind} />
        <label className="sr-only" htmlFor="composer-body">{tab.label}</label>
        <textarea id="composer-body" name="body" required placeholder={tab.placeholder} />
        <div className="row-end"><Submit label={tab.button} /></div>
      </form>
    </>
  );
}
