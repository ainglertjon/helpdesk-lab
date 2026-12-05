"use client";
import { useActionState } from "react";
import { loginAction } from "@/app/actions";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(loginAction, { message: "" });
  return (
    <form action={action} className="card" style={{ maxWidth: 380 }}>
      <input type="hidden" name="next" value={next} />
      <label>Password
        <input id="password" name="password" type="password" required autoFocus autoComplete="current-password" />
      </label>
      <div className="row">
        <button disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
        {state.message ? <span className="msg-bad" role="alert">{state.message}</span> : null}
      </div>
    </form>
  );
}
