// Demo calls for the call assistant (synthetic; names and labs match the sample data).
import type { CallLine } from "@helpdesk-lab/shared";

export const SAMPLE_CALLS: { id: string; title: string; lines: CallLine[] }[] = [
  {
    id: "ast-power-outage",
    title: "Instrument down after a power outage (possible complaint)",
    lines: [
      { speaker: "agent", text: "Tarnwell technical support, this is Jo. How can I help?" },
      { speaker: "caller", text: "Hi Jo, it's Ana Ortiz, microbiology supervisor at Riverbend Regional. Our AST prime two is down." },
      { speaker: "agent", text: "Sorry to hear that. What's on the screen?" },
      { speaker: "caller", text: "It says E one oh four, carousel home position not found. We had a power outage around six this morning." },
      { speaker: "agent", text: "Can you read me the serial number? It's on the back or under About." },
      { speaker: "caller", text: "Sure, A S T P 2 dash 0 0 4 4 1 7." },
      { speaker: "agent", text: "Thanks. Were there panels running when the power went out?" },
      { speaker: "caller", text: "Yes, about twenty patient panels were incubating, and the power was out for almost an hour. Some of those were blood isolates from the ICU, so those results are going to be late." },
      { speaker: "agent", text: "Understood. Have you tried homing the carousel from the maintenance menu?" },
      { speaker: "caller", text: "Twice. It fails every time with the same error." },
    ],
  },
  {
    id: "bc-expansion",
    title: "Question about adding capacity (not a complaint)",
    lines: [
      { speaker: "agent", text: "Tarnwell support, Jo speaking." },
      { speaker: "caller", text: "Hi, this is Sam Whitley from Cedar County Public Health Lab. We have a B C two forty and we keep running out of space in winter." },
      { speaker: "caller", text: "Is there a way to add another module to it, and how long would the install take?" },
      { speaker: "agent", text: "Is everything working normally on the instrument otherwise?" },
      { speaker: "caller", text: "Oh yes, no problems at all, it's just capacity." },
    ],
  },
];
