import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { PRIORITIES, TICKET_STATES } from "@helpdesk-lab/shared";
import { ApiError, getTicket, type EventDto } from "@/lib/api";
import { Milestone } from "@/components/clock";
import { PriorityBadge, stateLabel, typeLabel } from "@/components/badges";
import { Time } from "@/components/time";
import { ArrowsIcon, ClockIcon, FlagIcon, NoteIcon, ReplyIcon, StarIcon, TicketIcon, WrenchIcon } from "@/components/icons";
import { ticketAction } from "@/app/actions";
import { Composer } from "./composer";

export const dynamic = "force-dynamic";

// The status path. Both pending states share one step.
const PATH = [
  { label: "New", to: "new", states: ["new"] },
  { label: "Open", to: "open", states: ["open"] },
  { label: "Pending", to: "pending_customer", states: ["pending_customer", "pending_third_party"] },
  { label: "Resolved", to: "resolved", states: ["resolved"] },
  { label: "Closed", to: "closed", states: ["closed"] },
];

function eventView(e: EventDto): { icon: ReactNode; cls: string; what: string; internal?: boolean } {
  const d = e.detail ?? {};
  switch (e.type) {
    case "created": return { icon: <StarIcon />, cls: "ico-created", what: "Ticket created" };
    case "reply_sent": return { icon: <ReplyIcon />, cls: "ico-reply", what: "Reply sent to requester" };
    case "note_added": return { icon: <NoteIcon />, cls: "ico-note", what: "Internal note", internal: true };
    case "workaround_recorded": return { icon: <WrenchIcon />, cls: "ico-workaround", what: "Workaround recorded" };
    case "state_changed": return { icon: <ArrowsIcon />, cls: "ico-state", what: `Status changed from ${stateLabel(String(d.from))} to ${stateLabel(String(d.to))}` };
    case "priority_changed": return { icon: <FlagIcon />, cls: "ico-priority", what: `Priority changed from ${String(d.from)} to ${String(d.to)}` };
    default: return { icon: <ClockIcon />, cls: "", what: e.type };
  }
}

export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await getTicket(id).catch((e) => { if (e instanceof ApiError) return null; throw e; });
  if (!t) notFound();
  const act = ticketAction.bind(null, t.id);
  const step = PATH.findIndex((p) => p.states.includes(t.state));
  const next = step >= 0 && step < PATH.length - 1 ? PATH[step === 1 ? 3 : step + 1] : undefined; // Open → Resolved skips Pending

  return (
    <>
      {/* Highlights panel */}
      <section className="card">
        <div className="page-head">
          <div className="page-title">
            <span className="tile tile-ticket"><TicketIcon /></span>
            <div>
              <div className="eyebrow">Ticket {String(t.number).padStart(5, "0")}</div>
              <h1>{t.subject}</h1>
            </div>
          </div>
          {next ? (
            <form action={act}>
              <input type="hidden" name="kind" value="state" />
              <input type="hidden" name="to" value={next.to} />
              <button className="brand">Mark as {next.label}</button>
            </form>
          ) : null}
        </div>
        <dl className="highlights">
          <div><dt>Priority</dt><dd><PriorityBadge p={t.priority} /></dd></div>
          <div><dt>Status</dt><dd>{stateLabel(t.state)}</dd></div>
          <div><dt>Type</dt><dd>{typeLabel(t.type)}</dd></div>
          <div><dt>Requester</dt><dd><a href={`mailto:${t.requester}`}>{t.requester}</a></dd></div>
          <div><dt>Opened</dt><dd><Time iso={t.createdAt} /></dd></div>
        </dl>
      </section>

      {/* Status path */}
      <section className="card">
        {step < 0 ? (
          <div className="path-wrap"><div className="banner">This ticket is <b>{stateLabel(t.state)}</b>. Reopen it from the Details panel.</div></div>
        ) : (
          <div className="path-wrap">
            <div className="path" aria-label="Status path">
              {PATH.map((p, i) => (
                <form key={p.label} action={act}>
                  <input type="hidden" name="kind" value="state" />
                  <input type="hidden" name="to" value={p.to} />
                  <button
                    type={i === step ? "button" : "submit"}
                    className={i < step ? "done" : i === step ? "current" : ""}
                    aria-current={i === step ? "step" : undefined}
                    title={i === step ? "Current status" : `Set status to ${p.label}`}
                  >
                    {i < step ? "✓ " : ""}{p.label}
                  </button>
                </form>
              ))}
            </div>
          </div>
        )}
      </section>

      <div className="record">
        {/* Details */}
        <section className="card area-details">
          <div className="card-head"><h2>Details</h2></div>
          <div className="card-body">
            <dl className="fields">
              <div><dt>Ticket number</dt><dd>{String(t.number).padStart(5, "0")}</dd></div>
              <div><dt>Subject</dt><dd>{t.subject}</dd></div>
              <div><dt>Requester</dt><dd>{t.requester}</dd></div>
              <div><dt>Type</dt><dd>{typeLabel(t.type)}</dd></div>
              <div><dt>Opened</dt><dd><Time iso={t.createdAt} /></dd></div>
              {t.awareAt ? <div><dt>Aware since</dt><dd><Time iso={t.awareAt} /></dd></div> : null}
            </dl>
            <form action={act} className="inline-form">
              <input type="hidden" name="kind" value="priority" />
              <label>Priority
                <select name="to" defaultValue={t.priority}>
                  {PRIORITIES.map((p) => <option key={p} value={p}>{typeLabel(p)}</option>)}
                </select>
              </label>
              <button>Save</button>
            </form>
            <form action={act} className="inline-form">
              <input type="hidden" name="kind" value="state" />
              <label>Status
                <select name="to" defaultValue={t.state}>
                  {TICKET_STATES.map((s) => <option key={s} value={s}>{stateLabel(s)}</option>)}
                </select>
              </label>
              <button>Save</button>
            </form>
          </div>
        </section>

        {/* Composer + activity */}
        <section className="card area-feed">
          <Composer action={act} />
          <div className="card-head"><h2>Activity</h2><span className="small muted">{t.events.length} items · newest first</span></div>
          <ul className="feed">
            {[...t.events].reverse().map((e) => {
              const v = eventView(e);
              return (
                <li key={e.id}>
                  <span className={`ico ${v.cls}`}>{v.icon}</span>
                  <div>
                    <div className="what">{v.what}</div>
                    <div className="when">{e.actor} · <Time iso={e.at} /></div>
                    {e.body ? <div className={`body${v.internal ? " internal" : ""}`}>{e.body}</div> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {/* SLA milestones */}
        <section className="card area-sla">
          <div className="card-head"><h2>SLA Milestones ({t.clocks.length})</h2></div>
          <div className="card-body" style={{ gap: 0 }}>
            {t.clocks.length === 0 ? <p className="muted small">No SLA policy matches this ticket.</p> : t.clocks.map((c) => <Milestone key={c.key} c={c} />)}
          </div>
        </section>
      </div>
    </>
  );
}
