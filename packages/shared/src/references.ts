// Starting regulatory reference library for field popups. Editable in Settings afterwards.
// Summaries are paraphrased in our own words (ISO, CLSI and IVDR texts are copyrighted; never paste them here).
// This is a reading aid, not regulatory advice: verify against the current official text with RA/QA.
import type { ReferenceSettings } from "./types.js";

export const DEFAULT_REFERENCE_SETTINGS: ReferenceSettings = {
  references: [
    {
      id: "fda-qmsr-820", source: "FDA", citation: "21 CFR Part 820", title: "Quality Management System Regulation (QMSR)",
      summary: "FDA's quality system rule for device manufacturers, IVDs included. Since February 2, 2026 it incorporates ISO 13485:2016 by reference and adds a few FDA-specific requirements, for example on records and on labeling and packaging.",
      practice: "Complaint and service records kept here are quality records and can be reviewed during an FDA inspection.",
      url: "https://www.ecfr.gov/current/title-21/part-820",
    },
    {
      id: "fda-820-35", source: "FDA", citation: "21 CFR 820.35", title: "Control of records",
      summary: "Adds FDA-specific content to complaint and servicing records on top of ISO 13485: identify the device (including any UDI and control numbers), who reported it and how to reach them, what happened, the investigation and its outcome, any reply, and whether the event was reported under Part 803.",
      practice: "Link the lab, the contact and the exact instrument on the ticket so the record carries this information.",
      url: "https://www.ecfr.gov/current/title-21/section-820.35",
    },
    {
      id: "qmsr-complaint-definition", source: "FDA", citation: "21 CFR 820.3 (QMSR) · ISO 13485:2016 §3.4", title: "What counts as a complaint",
      summary: "Under the QMSR, FDA uses the ISO 13485 definition of a complaint instead of its own former one: a written, electronic or oral communication alleging a deficiency in a device's identity, quality, durability, reliability, usability, safety or performance after it has been released from the organization's control, or in a service that affects the device's performance.",
      practice: "The old QSR test was 'after release for distribution'. Now ask whether the device was out of our control, and remember that a service we performed can be the subject of a complaint.",
      url: "https://www.ecfr.gov/current/title-21/section-820.3",
    },
    {
      id: "iso-13485-8-2-2", source: "ISO", citation: "ISO 13485:2016 §8.2.2", title: "Complaint handling",
      summary: "Requires documented procedures to handle complaints promptly: receive and record them, decide whether feedback is a complaint, investigate, decide whether a regulatory report is needed, deal with affected product, and start corrections or corrective actions. If a complaint isn't investigated, the reason is recorded.",
      practice: "Decide early whether this ticket is a complaint. Any report of wrong, delayed or missing results from an instrument usually is.",
      url: "https://www.iso.org/standard/59752.html",
    },
    {
      id: "iso-13485-8-2-3", source: "ISO", citation: "ISO 13485:2016 §8.2.3", title: "Reporting to regulatory authorities",
      summary: "Requires documented procedures for notifying regulators when a complaint meets reporting criteria, and records of those reports.",
      url: "https://www.iso.org/standard/59752.html",
    },
    {
      id: "iso-13485-7-5-4", source: "ISO", citation: "ISO 13485:2016 §7.5.4", title: "Servicing activities",
      summary: "Where servicing is required, the manufacturer keeps documented servicing procedures and records, and analyzes those records to see whether a service event is really a complaint and to drive improvement.",
      practice: "A service call is not automatically 'just service'. Review it for complaint content before closing.",
      url: "https://www.iso.org/standard/59752.html",
    },
    {
      id: "iso-13485-7-5-8", source: "ISO", citation: "ISO 13485:2016 §7.5.8–7.5.9", title: "Identification and traceability",
      summary: "Product is identified throughout its life, including UDI where regulations require it, so service, complaint and field action records trace back to the exact unit and its history.",
      url: "https://www.iso.org/standard/59752.html",
    },
    {
      id: "fda-udi-830", source: "FDA", citation: "21 CFR Part 830", title: "Unique Device Identification",
      summary: "Sets up the UDI system. A UDI combines a device identifier (DI: labeler plus version or model) with production identifiers (PI: such as lot, serial number and dates). DIs are recorded in FDA's GUDID database.",
      practice: "Record the UDI-DI and the serial number exactly as labeled on the instrument.",
      url: "https://www.ecfr.gov/current/title-21/part-830",
    },
    {
      id: "fda-803-3", source: "FDA", citation: "21 CFR 803.3", title: "MDR definitions: \"become aware\", \"caused or contributed\", \"malfunction\", \"serious injury\"",
      summary: "A manufacturer becomes aware when an employee with relevant responsibilities learns of information that reasonably suggests a reportable event. MDR deadlines count from that moment, not from when the ticket was logged or triaged.",
      practice: "Fill in 'Aware since' with the earliest date anyone in the company learned of the event.",
      url: "https://www.ecfr.gov/current/title-21/section-803.3",
    },
    {
      id: "fda-803-50", source: "FDA", citation: "21 CFR 803.50", title: "Individual adverse event reports (manufacturers)",
      summary: "Manufacturers report within 30 calendar days of becoming aware of information reasonably suggesting their device may have caused or contributed to a death or serious injury, or malfunctioned in a way likely to do so if it happened again.",
      practice: "For IVDs the route to harm is usually an erroneous or delayed result. Capture what was reported to clinicians and whether patient care was affected.",
      url: "https://www.ecfr.gov/current/title-21/section-803.50",
    },
    {
      id: "fda-803-53", source: "FDA", citation: "21 CFR 803.53", title: "Five-day reports",
      summary: "A report within 5 work days is required when an event calls for remedial action to prevent an unreasonable risk of substantial harm to public health, or when FDA asks for one.",
      url: "https://www.ecfr.gov/current/title-21/section-803.53",
    },
    {
      id: "fda-803-12", source: "FDA", citation: "21 CFR 803.12–803.13", title: "Where and how to submit MDRs",
      summary: "Manufacturer MDRs are submitted to FDA electronically (eMDR) unless FDA grants an exemption. Keep the submission's confirmation and report number with the complaint record.",
      practice: "Enter the report number when you mark a report submitted.",
      url: "https://www.ecfr.gov/current/title-21/section-803.12",
    },
    {
      id: "fda-803-17", source: "FDA", citation: "21 CFR 803.17–803.18", title: "Written MDR procedures and MDR files",
      summary: "Manufacturers keep written procedures for identifying, evaluating and submitting MDR-reportable events, and keep MDR event files, including the deliberations behind a decision not to report.",
      practice: "Write down the reasoning for every reportability decision, especially 'not reportable'.",
      url: "https://www.ecfr.gov/current/title-21/section-803.17",
    },
    {
      id: "fda-806-10", source: "FDA", citation: "21 CFR 806.10", title: "Reports of corrections and removals",
      summary: "Manufacturers report a correction or removal made to reduce a risk to health, or to remedy a violation that may present a risk to health, within 10 working days of starting it.",
      practice: "A field fix (software patch, part swap, labeling change) rolled out to reduce a health risk may be a reportable correction.",
      url: "https://www.ecfr.gov/current/title-21/section-806.10",
    },
    {
      id: "iso-13485-8-5-2", source: "ISO", citation: "ISO 13485:2016 §8.5.2", title: "Corrective action",
      summary: "Find and remove the causes of nonconformities, including those found through complaints, in proportion to their effects, then verify the action worked and didn't create new problems.",
      url: "https://www.iso.org/standard/59752.html",
    },
    {
      id: "iso-14971", source: "ISO", citation: "ISO 14971:2019", title: "Application of risk management to medical devices",
      summary: "Lifecycle risk management. Production and post-production information, including complaints and service data, is collected and reviewed to confirm risk estimates still hold and controls still work.",
      practice: "Priority should reflect potential patient risk, not only the customer's inconvenience.",
      url: "https://www.iso.org/standard/72704.html",
    },
    {
      id: "cms-clia-493", source: "CMS", citation: "42 CFR Part 493 (CLIA)", title: "Laboratory requirements",
      summary: "Laboratories testing human specimens for health purposes must hold a CLIA certificate for the complexity of testing they perform. Each laboratory has a 10-character CLIA number.",
      url: "https://www.ecfr.gov/current/title-42/part-493",
    },
    {
      id: "cms-493-1254", source: "CMS", citation: "42 CFR 493.1254", title: "Maintenance and function checks",
      summary: "Laboratories perform and document the maintenance and function checks the manufacturer specifies for equipment and test systems, or ones the lab establishes where none are specified.",
      practice: "When an instrument is down or degraded, note the last maintenance and function checks. The lab will need them.",
      url: "https://www.ecfr.gov/current/title-42/section-493.1254",
    },
    {
      id: "clsi-m100", source: "CLSI", citation: "CLSI M100", title: "Performance Standards for Antimicrobial Susceptibility Testing",
      summary: "Updated tables of interpretive breakpoints and quality control ranges used to categorize AST results. A breakpoint change can change a reported susceptible / intermediate / resistant call, so instrument software and lab procedures must stay aligned.",
      url: "https://clsi.org/",
    },
    {
      id: "clsi-m52", source: "CLSI", citation: "CLSI M52", title: "Verification of Commercial Microbial Identification and AST Systems",
      summary: "Guidance for laboratories verifying commercial identification and AST systems before reporting patient results, and after significant changes.",
      practice: "New installs and major software updates usually trigger lab verification work. Plan service visits around it.",
      url: "https://clsi.org/",
    },
    {
      id: "eu-ivdr-82", source: "EU", citation: "IVDR (EU) 2017/746, Art. 82", title: "Reporting of serious incidents and field safety corrective actions",
      summary: "For IVDs on the EU market, serious incidents are reported as soon as a causal link is established or reasonably possible, and no later than 15 days after awareness. Shorter limits apply: 2 days for a serious public health threat, 10 days for death or an unanticipated serious deterioration in health.",
      url: "https://eur-lex.europa.eu/eli/reg/2017/746/oj",
    },
  ],
  fields: {
    "account.cliaNumber": ["cms-clia-493"],
    "contact.role": ["fda-820-35"],
    "asset.productLine": ["clsi-m100", "clsi-m52"],
    "asset.serialNumber": ["iso-13485-7-5-8", "fda-udi-830"],
    "asset.udiDi": ["fda-udi-830"],
    "asset.status": ["iso-13485-7-5-4", "cms-493-1254"],
    "ticket.type": ["iso-13485-8-2-2", "iso-13485-7-5-4"],
    "ticket.priority": ["iso-14971"],
    "ticket.awareAt": ["fda-803-3", "fda-803-50", "eu-ivdr-82"],
    "ticket.contact": ["fda-820-35"],
    "ticket.asset": ["fda-820-35", "iso-13485-7-5-8"],
    "ticket.workaround": ["fda-806-10", "iso-13485-8-5-2"],
    "ticket.complaint": ["qmsr-complaint-definition", "iso-13485-8-2-2", "fda-820-35", "iso-13485-7-5-4"],
    "screening.deficiency": ["qmsr-complaint-definition"],
    "screening.released": ["qmsr-complaint-definition", "fda-qmsr-820"],
    "screening.service": ["qmsr-complaint-definition", "iso-13485-7-5-4"],
    "screening.information_only": ["qmsr-complaint-definition", "iso-13485-8-2-2"],
    "screening.triggers": ["fda-803-50", "fda-803-3", "iso-14971"],
    "ticket.patientImpact": ["fda-803-3", "fda-803-50", "iso-14971"],
    "ticket.mdr": ["fda-803-50", "fda-803-53", "fda-803-17"],
    "ticket.ivdr": ["eu-ivdr-82"],
    "ticket.reportSubmitted": ["fda-803-12", "iso-13485-8-2-3", "fda-820-35"],
    "workOrder.type": ["iso-13485-7-5-4", "cms-493-1254", "clsi-m52"],
    "workOrder.completion": ["fda-820-35", "iso-13485-7-5-4", "fda-806-10"],
  },
};
