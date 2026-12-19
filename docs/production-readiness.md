# Production readiness: what a real medical device company would need

Helpdesk Lab is a demo with fictional products and synthetic data. This page lists what would have to change before its voice and assistant features could be used for real customer support at a medical device manufacturer. It is an engineering view, not regulatory advice: the company's quality and regulatory functions decide.

## What the design already gets right

- **The assistant proposes, a person decides.** Model output is never written to the database directly. Every reply, note, status change and work order is a proposal that an agent reviews, can edit, and applies. Applied changes carry an `assist` mark in the ticket history.
- **No complaint or reportability decisions by the model.** There is no tool, proposal kind or code path for them. The assistant may flag a *possible* complaint, but only with the caller's or requester's own words as evidence, checked in code. The decision stays with qualified staff, which is what complaint handling (ISO 13485 §8.2.2, FDA's QMSR) and medical device reporting (21 CFR 803) expect.
- **Answers grounded in controlled documents.** Customer-facing text may cite only the released product documents (IFU, operator manuals, field safety notices). Internal documents can't be cited or named. Wording that implies an event isn't reportable, mentions an unnamed "known issue", or tells a customer to open covers is caught in code: the model is told to rewrite it, and the agent sees a warning on the draft before sending.
- **A repeatable acceptance test.** The model eval (`docs/assistant-testing.md`) has written pass criteria, runs each case several times, and fails a case answered by a different model than the one requested. That is the kind of evidence a risk-based software validation (computer software assurance) builds on.
- **Voice is opt-in.** The voice switch is off by default and the whole app works without it.

## Blockers for real use

### 1. Where audio goes

Voice input uses the browser's speech recognition: Chrome sends microphone audio to Google, Edge to Microsoft. There is no business associate agreement (BAA) or data processing agreement covering that, and calls about failed cultures or susceptibility results can contain patient identifiers.

Needed: a speech-to-text service under a BAA (for example Azure AI Speech, Amazon Transcribe Medical, Google Cloud Speech-to-Text with a BAA) or on-device recognition (for example Whisper running locally), behind the same voice switch. The same applies to the language model: production use needs a commercial agreement with Anthropic covering protected health information and suitable data retention terms.

### 2. Consent to transcribe calls

Several US states require every party's consent to record or transcribe a call, and other countries have their own rules. The call assistant needs a "this call may be transcribed" notice in the phone flow and a way for the agent to stop transcription for a call.

### 3. Transcripts as quality records

The call page keeps nothing until the agent creates a ticket; then the full transcript is saved as an internal note. Whether a transcript is part of the complaint record, how long it is kept, and whether it needs an audit trail and electronic-signature controls (21 CFR Part 11) is a quality-system decision. Until it is made, the demo's behaviour (saved only with a ticket, as an internal note marked "speech recognition, may contain errors") is a placeholder.

## Needed for validation

- **Pin the model.** `apps/api/src/model.ts` enables server-side fallbacks, so a request a safety classifier declines can be answered by another model. In a validated system that must be off: one model version, documented. Changing the model, prompts or tools then goes through change control, with the eval re-run as part of it.
- **Cite document revisions.** The knowledge documents carry `revision` and `effective` front matter, but citations name only the document and section (`AMRC2-IFU §6`). Citations in customer text should name the revision, and only released revisions should be searchable.
- **Decide whether wording warnings block.** Today a reply with a wording warning can still be sent after the agent reads the warning. A company may want the riskiest ones (a statement that an event isn't reportable) to block sending until the text is changed or a lead approves it.
- **Keep to the IFU.** The assistant troubleshoots instruments and points to the IFU; it must never interpret a patient result. Keeping that boundary (in prompts, in the eval, and in what the tools can reach) is what keeps the assistant a support tool rather than software that could itself be regulated as a medical device.
- **Read back what speech recognition hears.** Organism names and serial numbers are easy to mishear. The call assistant already shows which contact, lab and instrument it matched, checked in code against the CRM; the agent should confirm those before a ticket is created, and the same applies to anything else taken from speech.

## Running a public demo

Every assistant request is billed to the deployment's API key. A demo reachable from the internet needs:

- sign-in on (`APP_PASSWORD` and `SESSION_SECRET` set; it is always required in production builds),
- a monthly spend limit on the API key in the Anthropic Console,
- voice left off by default, with the note on the switch saying where audio goes.
