import { STATE_LABELS, type TicketState } from "@helpdesk-lab/shared";

export const stateLabel = (s: string) => STATE_LABELS[s as TicketState] ?? s;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replaceAll("_", " ");

export function PriorityBadge({ p }: { p: string }) {
  return <span className={`badge p-${p}`}>{cap(p)}</span>;
}

export const typeLabel = cap;

/** "in 3h 20m" / "2h overdue", from now. Server-rendered; fine because it's relative. */
export function relative(iso: string, now = Date.now()): { text: string; overdue: boolean } {
  const diff = Math.round((new Date(iso).getTime() - now) / 60000);
  const abs = Math.abs(diff);
  const d = Math.floor(abs / 1440), h = Math.floor((abs % 1440) / 60), m = abs % 60;
  const span = d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
  return diff >= 0 ? { text: `in ${span}`, overdue: false } : { text: `${span} overdue`, overdue: true };
}
