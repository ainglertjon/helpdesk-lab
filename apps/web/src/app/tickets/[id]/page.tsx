import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { PRIORITIES, TICKET_STATES } from "@helpdesk-lab/shared";
import Link from "next/link";
import { getComplaintSettings, getDirectory, getReferences, getSla, getTicket, getWorkOrders, type EventDto } from "@/lib/api";
import { WorkOrderTable } from "@/components/work-orders";
import { Milestone } from "@/components/clock";
import { AssetStatus, label, pad, PriorityBadge, stateLabel, TierBadge, typeLabel } from "@/components/badges";
import { Time } from "@/components/time";
import { ArrowsIcon, BuildingIcon, ClockIcon, FlagIcon, NoteIcon, ReplyIcon, StarIcon, TicketIcon, WrenchIcon } from "@/components/icons";
import { ticketAction, ticketFormAction } from "@/app/actions";
import { RefInfo } from "@/components/ref-info";
import { ActionForm, Submit } from "@/components/action-form";
import { LinkPickers } from "@/components/link-pickers";
import { Composer } from "./composer";
import { AssessmentPanel } from "./assessment";
import { AssistantPanel } from "./assistant";

/** "drafted with the assistant (edited) · AMRC2-OM §6" when an applied proposal made this event. */
function assistLabel(e: EventDto): string | null {
  const a = (e.detail as { assist?: { edited?: boolean; sources?: string[] } } | null)?.assist;
  if (!a) return null;
  return `drafted with the assistant${a.edited ? " (edited before applying)" : ""}${a.sources?.length ? ` · ${a.sources.join(", ")}` : ""}`;
}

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
    case "links_changed": return { icon: <BuildingIcon />, cls: "ico-state", what: "Linked lab, contact or instrument updated" };
    case "screening_updated": return { icon: <NoteIcon />, cls: "ico-note", what: `Complaint screening updated · ${String(d.suggestion).replaceAll("_", " ")}` };
    case "complaint_decided": return { icon: <FlagIcon />, cls: "ico-priority", what: `Complaint decision: ${label(String(d.to))} (was ${label(String(d.from))})` };
    case "impact_changed": return { icon: <FlagIcon />, cls: "ico-priority", what: `Patient impact: ${label(String(d.to))} (was ${label(String(d.from))})` };
    case "reportability_set": return { icon: <FlagIcon />, cls: "ico-priority", what: `${label(String(d.regime))} decision: ${label(String(d.to))} (was ${label(String(d.from))})` };
    case "report_submitted": return { icon: <FlagIcon />, cls: "ico-reply", what: `${label(String(d.regime))} report submitted · ref ${String(d.reference)}` };
    default: return { icon: <ClockIcon />, cls: "", what: e.type };
  }
}

export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [t, refs, dir, workOrders, sla, complaintSettings] = await Promise.all([
    getTicket(id), getReferences(), getDirectory(), getWorkOrders({ ticketId: id }), getSla(), getComplaintSettings(),
  ]);
  if (!t) notFound();
  const act = ticketAction.bind(null, t.id);
  const actWithStatus = ticketFormAction.bind(null, t.id);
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
              <div className="eyebrow">Ticket {pad(t.number)}</div>
              <h1>{t.subject}{t.assessment.complaint === "complaint" ? <span className="flag">COMPLAINT</span> : null}</h1>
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
          <div><dt>Account</dt><dd>{t.account ? <><Link href={`/accounts/${t.account.id}`}>{t.account.name}</Link> <TierBadge tier={t.account.tier} /></> : "—"}</dd></div>
          <div><dt>Contact</dt><dd>{t.contact ? <>{t.contact.name} · <a href={`mailto:${t.contact.email}`}>{t.contact.email}</a></> : <a href={`mailto:${t.requester}`}>{t.requester}</a>}</dd></div>
          <div><dt>Instrument</dt><dd>{t.asset ? <><Link href={`/assets/${t.asset.id}`}>{t.asset.serialNumber}</Link> · {t.asset.model} · <AssetStatus status={t.asset.status} /></> : "—"}</dd></div>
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

      <AssistantPanel ticketId={t.id} />

      <AssessmentPanel t={t} refs={refs} complaintSettings={complaintSettings} />

      <section className="card">
        <div className="card-head">
          <h2>Work Orders ({workOrders.length})</h2>
          <Link href={`/work-orders/new?ticket=${t.id}`} className="btn">Create work order</Link>
        </div>
        {workOrders.length ? <WorkOrderTable orders={workOrders} tz={sla.calendar.timeZone} hideAccount /> : null}
      </section>

      <div className="record">
        {/* Details */}
        <section className="card area-details">
          <div className="card-head"><h2>Details</h2></div>
          <div className="card-body">
            <dl className="fields">
              <div><dt>Ticket number</dt><dd>{pad(t.number)}</dd></div>
              <div><dt>Subject</dt><dd>{t.subject}</dd></div>
              <div><dt>Requester</dt><dd>{t.requester}</dd></div>
              <div><dt><span className="field-label">Type<RefInfo field="ticket.type" refs={refs} label="Ticket type" /></span></dt><dd>{typeLabel(t.type)}</dd></div>
              <div><dt>Opened</dt><dd><Time iso={t.createdAt} /></dd></div>
              <div><dt><span className="field-label">Aware since<RefInfo field="ticket.awareAt" refs={refs} label="Awareness date" /></span></dt><dd>{t.awareAt ? <Time iso={t.awareAt} /> : <span className="muted">Not recorded</span>}</dd></div>
              {t.asset?.udiDi ? <div><dt>Instrument UDI-DI</dt><dd>{t.asset.udiDi}</dd></div> : null}
              {t.contact ? <div><dt>Contact role</dt><dd>{label(t.contact.role)}{t.contact.phone ? <> · <a href={`tel:${t.contact.phone}`}>{t.contact.phone}</a></> : null}</dd></div> : null}
            </dl>
            <form action={act} className="inline-form">
              <input type="hidden" name="kind" value="priority" />
              <label><span className="field-label">Priority<RefInfo field="ticket.priority" refs={refs} label="Priority" /></span>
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
          <details className="add">
            <summary>Related records</summary>
            <ActionForm action={actWithStatus} className="card-body">
              <input type="hidden" name="kind" value="links" />
              <div style={{ paddingTop: 12 }}>
                <LinkPickers
                  dir={dir}
                  initial={{ accountId: t.account?.id ?? "", contactId: t.contact?.id ?? "", assetId: t.asset?.id ?? "" }}
                  infoContact={<RefInfo field="ticket.contact" refs={refs} label="Contact on the ticket" />}
                  infoAsset={<RefInfo field="ticket.asset" refs={refs} label="Instrument on the ticket" />}
                />
              </div>
              <div className="btn-group" style={{ justifyContent: "flex-end" }}><Submit>Save links</Submit></div>
            </ActionForm>
          </details>
        </section>

        {/* Composer + activity */}
        <section className="card area-feed">
          <Composer action={act} workaroundInfo={<RefInfo field="ticket.workaround" refs={refs} label="Workarounds and field fixes" />} />
          <div className="card-head"><h2>Activity</h2><span className="small muted">{t.events.length} items · newest first</span></div>
          <ul className="feed">
            {[...t.events].reverse().map((e) => {
              const v = eventView(e);
              return (
                <li key={e.id}>
                  <span className={`ico ${v.cls}`}>{v.icon}</span>
                  <div>
                    <div className="what">{v.what}</div>
                    <div className="when">{e.actor} · <Time iso={e.at} />{assistLabel(e) ? <span className="pill assisted">{assistLabel(e)}</span> : null}</div>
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
