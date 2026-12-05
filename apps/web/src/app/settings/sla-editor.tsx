"use client";
import { useActionState } from "react";
import { saveSlaAction } from "@/app/actions";

export function SlaEditor({ initial }: { initial: string }) {
  const [state, action, pending] = useActionState(saveSlaAction, { ok: true, message: "" });
  return (
    <form action={action} className="card">
      <h2>Edit calendar and policies</h2>
      <p className="muted">Raw JSON for now. Saving re-times every ticket's clocks immediately, because clocks are computed on read.</p>
      <textarea id="sla-json" name="json" className="code" defaultValue={initial} spellCheck={false} />
      <div className="row">
        <button disabled={pending}>{pending ? "Saving…" : "Save settings"}</button>
        {state.message ? <span className={state.ok ? "msg-ok" : "msg-bad"} role="status">{state.message}</span> : null}
      </div>
    </form>
  );
}
