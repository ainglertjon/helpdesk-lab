import { CallConsole } from "./call-console";

export const metadata = { title: "Call assistant · Helpdesk Lab" };

export default function CallsPage() {
  return (
    <>
      <section className="card">
        <div className="page-head">
          <div className="page-title">
            <div>
              <div className="eyebrow">Phone support</div>
              <h1>Call assistant</h1>
            </div>
          </div>
        </div>
        <p className="page-meta">
          Listens to the call transcript and suggests what to ask, which manual section to open and whether the call may be a complaint.
          It never decides anything: you create the ticket and make the complaint assessment.
        </p>
      </section>
      <CallConsole />
    </>
  );
}
