"use client";
// A form that shows the action's error (or success) message and keeps what was typed when a save fails.
// (React resets a form after a form action finishes; submitting through a transition instead avoids that.)
import { createContext, startTransition, useActionState, useContext, type ReactNode } from "react";
import type { FormState } from "@/app/actions";

const Pending = createContext(false);

export function ActionForm({ action, children, className }: {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  children: ReactNode;
  className?: string;
}) {
  const [state, formAction, pending] = useActionState(action, { message: "" });
  return (
    <form
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        // Include the clicked button's name/value (e.g. a status chevron).
        const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        const data = new FormData(e.currentTarget, submitter);
        startTransition(() => formAction(data));
      }}
    >
      <Pending.Provider value={pending}>{children}</Pending.Provider>
      {state.message ? <p className={`small ${state.ok ? "msg-ok" : "msg-bad"}`} role={state.ok ? "status" : "alert"} style={{ margin: 0 }}>{state.message}</p> : null}
    </form>
  );
}

export function Submit({ children, className = "brand" }: { children: ReactNode; className?: string }) {
  const pending = useContext(Pending);
  return <button className={className} disabled={pending}>{pending ? "Saving…" : children}</button>;
}
