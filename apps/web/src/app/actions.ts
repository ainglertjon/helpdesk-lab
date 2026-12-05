"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { apiFetch, ApiError } from "@/lib/api";

export async function createTicketAction(form: FormData) {
  const awareAt = String(form.get("awareAt") ?? "");
  const { id } = await apiFetch<{ id: string }>("/tickets", {
    method: "POST",
    body: JSON.stringify({
      subject: form.get("subject"),
      requester: form.get("requester"),
      type: form.get("type"),
      priority: form.get("priority"),
      awareAt: awareAt ? new Date(awareAt).toISOString() : null,
    }),
  });
  revalidatePath("/");
  redirect(`/tickets/${id}`);
}

export async function ticketAction(id: string, form: FormData) {
  const kind = String(form.get("kind"));
  const payload = kind === "state" || kind === "priority" ? { kind, to: form.get("to") } : { kind, body: form.get("body") };
  await apiFetch(`/tickets/${id}/actions`, { method: "POST", body: JSON.stringify(payload) });
  revalidatePath(`/tickets/${id}`);
  revalidatePath("/");
}

export async function saveSlaAction(_prev: { message: string; ok: boolean }, form: FormData) {
  let parsed: unknown;
  try {
    parsed = JSON.parse(String(form.get("json") ?? ""));
  } catch {
    return { ok: false, message: "That isn't valid JSON. Check for a missing comma or quote." };
  }
  try {
    await apiFetch("/settings/sla", { method: "PUT", body: JSON.stringify(parsed) });
  } catch (e) {
    return { ok: false, message: e instanceof ApiError ? e.message : "Couldn't reach the API." };
  }
  revalidatePath("/", "layout");
  return { ok: true, message: "Saved. Every ticket's clocks now use these settings." };
}
