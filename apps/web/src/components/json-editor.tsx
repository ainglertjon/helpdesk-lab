"use client";
import { useActionState } from "react";
import type { FormState } from "@/app/actions";

/** A raw JSON settings editor; the API validates on save and the message explains any problem. */
export function JsonEditor({ title, hint, initial, action }: {
  title: string; hint: string; initial: string;
  action: (prev: FormState, form: FormData) => Promise<FormState>;
}) {
  const [state, formAction, pending] = useActionState(action, { ok: true, message: "" });
  return (
    <section className="card">
      <details>
        <summary className="card-head" style={{ cursor: "pointer" }}><h2>{title}</h2></summary>
        <form action={formAction} className="card-body">
          <p className="small muted" style={{ margin: 0 }}>{hint}</p>
          <textarea name="json" className="code" defaultValue={initial} spellCheck={false} />
          <div className="btn-group" style={{ alignItems: "center" }}>
            <button className="brand" disabled={pending}>{pending ? "Saving…" : "Save"}</button>
            {state.message ? <span className={state.ok ? "msg-ok" : "msg-bad"} role="status">{state.message}</span> : null}
          </div>
        </form>
      </details>
    </section>
  );
}
