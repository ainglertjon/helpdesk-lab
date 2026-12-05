// Server-side calls to the API. Every API call in the web app goes through apiFetch.
import type { ClockView, SlaSettings } from "@helpdesk-lab/shared";

const API_URL = process.env.API_URL ?? "http://localhost:4100";
const API_TOKEN = process.env.API_TOKEN;

export class ApiError extends Error {}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(API_TOKEN ? { authorization: `Bearer ${API_TOKEN}` } : {}),
      ...init?.headers,
    },
    cache: "no-store",
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((body as { error?: string }).error ?? `API returned ${res.status}`);
  return body as T;
}

type Json<T> = { [K in keyof T]: T[K] extends Date ? string : T[K] extends Date | null ? string | null : T[K] };

export interface EventDto { id: string; type: string; body: string | null; detail: Record<string, unknown> | null; actor: string; at: string }
export interface TicketDto {
  id: string; number: number; subject: string; requester: string; type: string; priority: string; state: string;
  awareAt: string | null; createdAt: string; events: EventDto[]; clocks: Json<ClockView>[];
}

export const getTickets = () => apiFetch<TicketDto[]>("/tickets");
export const getTicket = (id: string) => apiFetch<TicketDto>(`/tickets/${id}`);
export const getSla = () => apiFetch<SlaSettings>("/settings/sla");
