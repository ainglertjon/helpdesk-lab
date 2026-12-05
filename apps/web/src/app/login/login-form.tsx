"use client";
import { useActionState } from "react";
import { loginAction } from "@/app/actions";
import { LockIcon } from "@/components/icons";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(loginAction, { message: "" });
  return (
    <section className="card center-card">
      <div className="page-head">
        <div className="page-title">
          <span className="tile tile-settings"><LockIcon /></span>
          <div><div className="eyebrow">Helpdesk Lab</div><h1>Sign in</h1></div>
        </div>
      </div>
      <form action={action} className="card-body">
        <input type="hidden" name="next" value={next} />
        <label>Password
          <input id="password" name="password" type="password" required autoFocus autoComplete="current-password" />
        </label>
        {state.message ? <span className="msg-bad small" role="alert">{state.message}</span> : null}
        <button className="brand" disabled={pending} style={{ justifyContent: "center" }}>{pending ? "Signing in…" : "Sign in"}</button>
      </form>
    </section>
  );
}
