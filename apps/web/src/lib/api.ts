// Server-side calls to the API. Every API call in the web app goes through apiFetch.
import type { Assessment, ClockView, ComplaintSettings, ReferenceSettings, SlaSettings } from "@helpdesk-lab/shared";
import { PUBLIC_DEMO_HEADER } from "@helpdesk-lab/shared/demo";
import { publicDemo } from "./session";
import { visitorHeader } from "./visitor";

const API_URL = process.env.API_URL ?? "http://localhost:4100";
const API_TOKEN = process.env.API_TOKEN;

export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

/**
 * Every call carries the visitor id (for the public demo's limits) and, in the public demo, x-public-demo: 1,
 * so an API that isn't in demo mode refuses to serve an open site instead of running unguarded.
 */
export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(API_TOKEN ? { authorization: `Bearer ${API_TOKEN}` } : {}),
      ...(publicDemo() ? { [PUBLIC_DEMO_HEADER]: "1" } : {}),
      ...(await visitorHeader()),
      ...init?.headers,
    },
    cache: "no-store",
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((body as { error?: string }).error ?? `API returned ${res.status}`, res.status);
  return body as T;
}

/** Returns null for a 404 so pages can call notFound(). */
export async function apiFind<T>(path: string): Promise<T | null> {
  try { return await apiFetch<T>(path); } catch (e) { if (e instanceof ApiError && e.status === 404) return null; throw e; }
}

type Json<T> = { [K in keyof T]: T[K] extends Date ? string : T[K] extends Date | null ? string | null : T[K] };

export interface EventDto { id: string; type: string; body: string | null; detail: Record<string, unknown> | null; actor: string; at: string }
export interface AccountRef { id: string; name: string; tier: string }
export interface ContactRef { id: string; name: string; email: string; phone: string | null; role: string }
export interface AssetRef { id: string; model: string; serialNumber: string; productLine: string; status: string; udiDi: string | null }
export interface TicketDto {
  id: string; number: number; subject: string; requester: string; type: string; priority: string; state: string;
  awareAt: string | null; createdAt: string; events: EventDto[]; clocks: Json<ClockView>[];
  account: AccountRef | null; contact: ContactRef | null; asset: AssetRef | null;
  assessment: Assessment;
}

export interface AccountDto {
  id: string; number: number; name: string; labType: string; tier: string; cliaNumber: string | null;
  phone: string | null; city: string | null; region: string | null; notes: string | null; createdAt: string;
}
export interface AccountListDto extends AccountDto { contactCount: number; assetCount: number; openTicketCount: number }
export interface ContactDto { id: string; accountId: string; name: string; email: string; phone: string | null; role: string }
export interface AssetDto {
  id: string; accountId: string; productLine: string; model: string; serialNumber: string; udiDi: string | null;
  location: string | null; status: string; installedAt: string | null; warrantyEnd: string | null;
}
export interface AccountDetailDto extends AccountDto { contacts: ContactDto[]; assets: AssetDto[]; tickets: TicketDto[] }
export interface AssetDetailDto extends AssetDto { account: AccountRef; tickets: TicketDto[] }
export interface Directory {
  accounts: AccountRef[];
  contacts: { id: string; name: string; email: string; accountId: string }[];
  assets: { id: string; model: string; serialNumber: string; productLine: string; accountId: string }[];
}

export interface TechnicianDto { id: string; name: string; email: string; phone: string | null; region: string | null; skills: string[]; active: boolean }
export interface WorkOrderEventDto { id: string; type: string; body: string | null; detail: Record<string, unknown> | null; actor: string; at: string }
export interface WorkOrderDto {
  id: string; number: number; summary: string; type: string; status: string; priority: string;
  scheduledStart: string | null; scheduledEnd: string | null; resolution: string | null; createdAt: string;
  account: { id: string; name: string; tier: string; city: string | null; region: string | null };
  asset: { id: string; model: string; serialNumber: string; productLine: string; status: string; location: string | null } | null;
  technician: { id: string; name: string; email: string; phone: string | null; skills: string[] } | null;
  ticket: { id: string; number: number; subject: string } | null;
  events: WorkOrderEventDto[];
  clocks: Json<ClockView>[];
  skillGap: boolean;
}
export interface BoardDto { technicians: TechnicianDto[]; scheduled: WorkOrderDto[]; unscheduled: WorkOrderDto[] }

export const getTechnicians = () => apiFetch<TechnicianDto[]>("/technicians");
export const getWorkOrders = (q: Record<string, string> = {}) => apiFetch<WorkOrderDto[]>(`/work-orders?${new URLSearchParams(q)}`);
export const getWorkOrder = (id: string) => apiFind<WorkOrderDto>(`/work-orders/${id}`);
export const getBoard = (from: Date, to: Date) => apiFetch<BoardDto>(`/dispatch/board?${new URLSearchParams({ from: from.toISOString(), to: to.toISOString() })}`);

export interface Tally { met: number; missed: number; open: number; attainment: number | null }
export interface ReportDto {
  days: number; since: string; now: string; timeZone: string; weekly: boolean;
  tickets: {
    created: number; resolved: number; backlog: number; breachedOpen: number; attainment: Tally;
    medianHoursToFirstReply: number | null; medianHoursToResolution: number | null;
    byType: { type: string; count: number }[]; byPriority: { priority: string; count: number }[];
  };
  volume: { bucket: string; created: number; resolved: number }[];
  sla: ({ label: string } & Tally)[];
  regulatory: {
    complaints: number; complaintRate: number | null; decided: number; awaitingDecision: number; decisionOnTime: Tally;
    mdrReportable: number; ivdrReportable: number; mdr: Tally; ivdr: Tally; patientImpact: { impact: string; count: number }[];
  };
  field: {
    created: number; completed: number; open: number; onsite: Tally; completion: Tally; medianHoursToOnsite: number | null;
    firstTimeFix: number | null; fixedTickets: number; skillGaps: number; availableHours: number;
    technicians: { id: string; name: string; assigned: number; completed: number; scheduledHours: number; utilization: number | null; onsite: Tally }[];
  };
  instruments: { downNow: number; degradedNow: number; top: { id: string; label: string; status: string; tickets: number; complaints: number; workOrders: number }[] };
  accounts: { id: string; name: string; tier: string; tickets: number; open: number; complaints: number; attainment: number | null }[];
}
export const getReport = (days: number) => apiFetch<ReportDto>(`/reports?days=${days}`);

export const getTickets = () => apiFetch<TicketDto[]>("/tickets");
export const getTicket = (id: string) => apiFind<TicketDto>(`/tickets/${id}`);
export const getSla = () => apiFetch<SlaSettings>("/settings/sla");
export const getReferences = () => apiFetch<ReferenceSettings>("/settings/references");
export const getComplaintSettings = () => apiFetch<ComplaintSettings>("/settings/complaint");
export const getAccounts = () => apiFetch<AccountListDto[]>("/accounts");
export const getAccount = (id: string) => apiFind<AccountDetailDto>(`/accounts/${id}`);
export const getContacts = () => apiFetch<(ContactDto & { account: { id: string; name: string } })[]>("/contacts");
export const getAssets = () => apiFetch<(AssetDto & { account: { id: string; name: string } })[]>("/assets");
export const getAsset = (id: string) => apiFind<AssetDetailDto>(`/assets/${id}`);
export const getDirectory = () => apiFetch<Directory>("/directory");

// ─── Assistant and product documents ───────────────────────────────────────
export type { AssistResult, CallInsight, CallLine, Proposal, SourceRef } from "@helpdesk-lab/shared";
import type { KnowledgeDoc, MacroSettings } from "@helpdesk-lab/shared";
export type KnowledgeSummary = Omit<KnowledgeDoc, "sections"> & { sections: { number: string; heading: string }[] };
export const getKnowledgeList = () => apiFetch<KnowledgeSummary[]>("/knowledge");
export const getKnowledgeDoc = (id: string) => apiFind<KnowledgeDoc>(`/knowledge/${encodeURIComponent(id)}`);
export const getMacros = () => apiFetch<MacroSettings>("/settings/macros");
