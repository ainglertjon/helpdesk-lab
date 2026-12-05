"use client";
import { useActionState } from "react";
import { saveSlaAction } from "@/app/actions";

export function SlaEditor({ initial }: { initial: string }) {
  const [state, action, pending] = useActionState(saveSlaAction, { ok: true, message: "" });
  return (
    <section className="card">
      <div className="card-head"><h2>Edit Calendar and Policies</h2></div>
      <form action={action} className="card-body">
        <p className="small muted" style={{ margin: 0 }}>Raw JSON for now. Saving re-times every ticket's clocks immediately, because clocks are computed on read.</p>
        <textarea id="sla-json" name="json" className="code" defaultValue={initial} spellCheck={false} />
        <div className="btn-group" style={{ alignItems: "center" }}>
          <button className="brand" disabled={pending}>{pending ? "Saving…" : "Save settings"}</button>
          {state.message ? <span className={state.ok ? "msg-ok" : "msg-bad"} role="status">{state.message}</span> : null}
        </div>
      </form>
    </section>
  );
}
