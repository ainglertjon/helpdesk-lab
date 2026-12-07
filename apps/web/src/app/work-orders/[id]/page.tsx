import Link from "next/link";
import { notFound } from "next/navigation";
import { WORK_ORDER_PATH } from "@helpdesk-lab/shared";
import { getReferences, getSla, getTechnicians, getWorkOrder, type WorkOrderEventDto } from "@/lib/api";
import { workOrderFormAction } from "@/app/actions";
import { ActionForm, Submit } from "@/components/action-form";
import { AssetStatus, label, pad, PriorityBadge, TierBadge } from "@/components/badges";
import { Milestone } from "@/components/clock";
import { ArrowsIcon, NoteIcon, PersonIcon, StarIcon, WrenchIcon, ClockIcon } from "@/components/icons";
import { RefInfo } from "@/components/ref-info";
import { Time } from "@/components/time";
import { svcTime, woNumber, WoStatus } from "@/components/work-orders";

export const dynamic = "force-dynamic";

function eventView(e: WorkOrderEventDto, tz: string) {
  const d = e.detail ?? {};
  switch (e.type) {
    case "created": return { icon: <StarIcon />, cls: "ico-created", what: "Work order created" };
    case "status_changed": return { icon: <ArrowsIcon />, cls: "ico-state", what: d.from ? `Status: ${label(String(d.from))} → ${label(String(d.to))}` : `Status: ${label(String(d.to))}` };
    case "assigned": return { icon: <PersonIcon />, cls: "ico-workaround", what: d.to ? `Assigned to ${String(d.to)}` : `Unassigned (was ${String(d.from)})` };
    case "scheduled": return { icon: <ClockIcon />, cls: "ico-workaround", what: `Scheduled ${String(d.technician)}: ${svcTime(String(d.start), tz)} – ${svcTime(String(d.end), tz, { hour: "numeric", minute: "2-digit" })}` };
    case "note_added": return { icon: <NoteIcon />, cls: "ico-note", what: "Note" };
    case "completed": return {
      icon: <WrenchIcon />, cls: "ico-reply",
      what: ["Completed", d.withoutOnSite ? `without an on-site visit: ${String(d.offsiteReason)}` : "", d.possibleComplaint ? "flagged as a possible complaint" : ""].filter(Boolean).join(" · "),
    };
    default: return { icon: <NoteIcon />, cls: "", what: e.type };
  }
}

export default async function WorkOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [w, techs, sla, refs] = await Promise.all([getWorkOrder(id), getTechnicians(), getSla(), getReferences()]);
  if (!w) notFound();
  const tz = sla.calendar.timeZone;
  const act = workOrderFormAction.bind(null, w.id);
  const closed = w.status === "completed" || w.status === "cancelled";
  const step = WORK_ORDER_PATH.indexOf(w.status as (typeof WORK_ORDER_PATH)[number]);
  const local = (iso: string | null) => {
    if (!iso) return { date: "", time: "" };
    const p = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso));
    const g = (t: string) => p.find((x) => x.type === t)?.value ?? "";
    return { date: `${g("year")}-${g("month")}-${g("day")}`, time: `${g("hour")}:${g("minute")}` };
  };
  const start = local(w.scheduledStart);
  const hours = w.scheduledStart && w.scheduledEnd ? (new Date(w.scheduledEnd).getTime() - new Date(w.scheduledStart).getTime()) / 3_600_000 : 2;
  const productLine = w.asset?.productLine;
  const wasOnSite = w.status === "on_site" || w.events.some((e) => e.type === "status_changed" && e.detail?.to === "on_site");

  return (
    <>
      <section className="card">
        <div className="page-head">
          <div className="page-title">
            <span className="tile tile-wo"><WrenchIcon /></span>
            <div><div className="eyebrow">{woNumber(w.number)} · {label(w.type)}</div><h1>{w.summary}</h1></div>
          </div>
          {w.ticket ? <Link href={`/tickets/${w.ticket.id}`} className="btn">Ticket {pad(w.ticket.number)}</Link> : null}
        </div>
        <dl className="highlights">
          <div><dt>Status</dt><dd><WoStatus status={w.status} /></dd></div>
          <div><dt>Priority</dt><dd><PriorityBadge p={w.priority} /></dd></div>
          <div><dt>Account</dt><dd><Link href={`/accounts/${w.account.id}`}>{w.account.name}</Link> <TierBadge tier={w.account.tier} /></dd></div>
          <div><dt>Instrument</dt><dd>{w.asset ? <><Link href={`/assets/${w.asset.id}`}>{w.asset.serialNumber}</Link> · {w.asset.model} · <AssetStatus status={w.asset.status} /></> : "—"}</dd></div>
          <div><dt>Technician</dt><dd>{w.technician ? <>{w.technician.name}{w.skillGap ? <span className="flag" title="Not trained on this product line">SKILL GAP</span> : null}</> : <span className="muted">Unassigned</span>}</dd></div>
          <div><dt>Scheduled</dt><dd>{w.scheduledStart ? `${svcTime(w.scheduledStart, tz)} – ${svcTime(w.scheduledEnd, tz, { hour: "numeric", minute: "2-digit" })}` : "—"}</dd></div>
        </dl>
      </section>

      <section className="card">
        {w.status === "cancelled" ? (
          <div className="path-wrap"><div className="banner">This work order was <b>cancelled</b>. See Activity for the reason.</div></div>
        ) : (
          <ActionForm action={act} className="path-wrap">
            <input type="hidden" name="kind" value="status" />
            <div className="path" aria-label="Status path">
              {WORK_ORDER_PATH.map((s, i) => (
                <button
                  key={s} name="to" value={s}
                  type={i === step || s === "completed" || closed ? "button" : "submit"}
                  className={i < step ? "done" : i === step ? "current" : ""}
                  aria-current={i === step ? "step" : undefined}
                  title={s === "completed" ? "Use Complete work order below" : i === step ? "Current status" : `Set status to ${label(s)}`}
                >
                  {i < step ? "✓ " : ""}{label(s)}
                </button>
              ))}
            </div>
          </ActionForm>
        )}
      </section>

      <div className="record">
        <section className="card area-details">
          <div className="card-head"><h2>Schedule</h2><span className="small muted">{tz}</span></div>
          {closed ? <div className="card-body"><p className="small muted" style={{ margin: 0 }}>Closed work orders can't be rescheduled.</p></div> : (
            <>
              <ActionForm action={act} className="card-body">
                <input type="hidden" name="kind" value="schedule" />
                <label>Technician
                  <select name="technicianId" required defaultValue={w.technician?.id ?? ""}>
                    <option value="" disabled>Choose…</option>
                    {techs.filter((t) => t.active).map((t) => (
                      <option key={t.id} value={t.id}>{t.name}{productLine ? (t.skills.includes(productLine) ? " ✓ trained" : " (not trained)") : ""}{t.region ? ` · ${t.region}` : ""}</option>
                    ))}
                  </select>
                </label>
                <div className="form-grid">
                  <label>Date<input name="date" type="date" required defaultValue={start.date} /></label>
                  <label>Start<input name="time" type="time" required defaultValue={start.time || "09:00"} /></label>
                  <label>Hours<input name="hours" type="number" min={0.5} max={24} step={0.5} defaultValue={hours} /></label>
                </div>
                <Submit>{w.scheduledStart ? "Reschedule" : "Schedule"}</Submit>
              </ActionForm>
              {w.technician && (w.status === "new" || w.status === "scheduled") ? (
                <ActionForm action={act} className="card-body">
                  <input type="hidden" name="kind" value="assign" />
                  <input type="hidden" name="technicianId" value="" />
                  <Submit className="">Unassign technician</Submit>
                </ActionForm>
              ) : null}
            </>
          )}
        </section>

        <section className="card area-feed">
          {!closed ? (
            <div id="complete">
              <div className="card-head"><h2 className="field-label">Complete Work Order<RefInfo field="workOrder.completion" refs={refs} label="Service records" /></h2></div>
              <ActionForm action={act} className="card-body">
                <input type="hidden" name="kind" value="complete" />
                <textarea name="resolution" required minLength={5} placeholder="What was found and done, parts replaced, function checks and results…" />
                {!wasOnSite ? (
                  <label>Reason for completing without an on-site visit <span className="req">*</span>
                    <textarea name="offsiteReason" required minLength={10} style={{ minHeight: 60 }}
                      placeholder="This work order never reached On site. E.g. fixed remotely, customer resolved it, duplicate, no longer needed…" />
                  </label>
                ) : null}
                <label className="check"><input type="checkbox" name="possibleComplaint" /> Findings may indicate a complaint (the device didn't perform as intended). This flags the linked ticket for complaint review.</label>
                <div className="btn-group" style={{ justifyContent: "space-between", alignItems: "center" }}>
                  <Submit>Complete work order</Submit>
                </div>
              </ActionForm>
              <details className="add">
                <summary>Cancel work order</summary>
                <ActionForm action={act} className="card-body">
                  <input type="hidden" name="kind" value="cancel" />
                  <input name="reason" required minLength={3} placeholder="Reason" />
                  <Submit className="">Cancel work order</Submit>
                </ActionForm>
              </details>
            </div>
          ) : w.resolution ? (
            <div className="card-body" style={{ paddingTop: 12 }}><b>Resolution</b><div className="feed-body">{w.resolution}</div></div>
          ) : null}
          <div className="card-head"><h2>Activity</h2></div>
          <ActionForm action={act} className="card-body">
            <input type="hidden" name="kind" value="note" />
            <textarea name="body" required placeholder="Add a note (parts on order, access instructions, call log…)" style={{ minHeight: 60 }} />
            <Submit className="">Add note</Submit>
          </ActionForm>
          <ul className="feed">
            {[...w.events].reverse().map((e) => {
              const v = eventView(e, tz);
              return (
                <li key={e.id}>
                  <span className={`ico ${v.cls}`}>{v.icon}</span>
                  <div>
                    <div className="what">{v.what}</div>
                    <div className="when">{e.actor} · <Time iso={e.at} /></div>
                    {e.body ? <div className="body">{e.body}</div> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="card area-sla">
          <div className="card-head"><h2>Field SLA ({w.clocks.length})</h2></div>
          <div className="card-body" style={{ gap: 0 }}>
            {w.clocks.length ? w.clocks.map((c) => <Milestone key={c.key} c={c} />) : <p className="muted small">No work order policy matches.</p>}
          </div>
        </section>
      </div>
    </>
  );
}
