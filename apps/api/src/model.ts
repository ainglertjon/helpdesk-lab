// The one place the API talks to Claude. Everything else takes a `CreateMessage` function, so tests can
// pass a scripted fake and the eval can wrap the real one.
import Anthropic from "@anthropic-ai/sdk";

export type MessageParams = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;
export type Message = Anthropic.Beta.Messages.BetaMessage;
export type CreateMessage = (params: MessageParams) => Promise<Message>;

export const ASSIST_MODEL = process.env.ASSIST_MODEL ?? "claude-opus-5-5";

const EFFORTS = ["low", "medium", "high"] as const;
export type Effort = (typeof EFFORTS)[number];

/**
 * Parses ASSIST_EFFORT. Unset or empty means the assistant's own default (medium). A wrong value makes the
 * ticket assistant unavailable (503, before any paid call) rather than stopping the whole API: the assistant
 * is optional everywhere else too.
 */
export function effortFrom(value: string | undefined): Effort | undefined {
  if (value === undefined || value.trim() === "") return undefined;
  if ((EFFORTS as readonly string[]).includes(value.trim())) return value.trim() as Effort;
  throw new AssistantUnavailable(`The assistant isn't set up correctly: ASSIST_EFFORT must be one of ${EFFORTS.join(", ")}, got "${value}".`);
}

/** Effort for the ticket assistant, read on each request. The call assistant keeps its own default. */
export const assistEffort = () => effortFrom(process.env.ASSIST_EFFORT);

/**
 * Shared request settings. Server-side fallbacks ("default") re-run a request that a safety classifier
 * declines on a model chosen by the API, inside the same call; the response's `model` says who answered.
 */
export const requestDefaults = (model: string) => ({
  model,
  betas: ["server-side-fallback-2026-07-01"],
  fallbacks: "default" as const,
});

let client: Anthropic | null = null;

/** Credentials come from ANTHROPIC_API_KEY (or an `ant auth login` profile locally). */
export const liveCreateMessage: CreateMessage = (params) => {
  client ??= new Anthropic();
  return client.beta.messages.create(params);
};

export class AssistantUnavailable extends Error {}

/** Map SDK errors to something the agent can act on; anything else is rethrown. */
export function explainModelError(e: unknown): never {
  if (e instanceof Anthropic.AuthenticationError || (e instanceof Error && /api key|credentials|authentication/i.test(e.message) && !(e instanceof Anthropic.APIError))) {
    throw new AssistantUnavailable("The assistant isn't set up: set ANTHROPIC_API_KEY on the API service.");
  }
  if (e instanceof Anthropic.RateLimitError) throw new AssistantUnavailable("The assistant is busy (rate limited). Try again in a minute.");
  if (e instanceof Anthropic.APIConnectionError) throw new AssistantUnavailable("Couldn't reach the Claude API.");
  if (e instanceof Anthropic.InternalServerError) throw new AssistantUnavailable("The Claude API had a problem. Try again.");
  if (e instanceof Anthropic.APIError) {
    // Other API errors (400 invalid request, 403, 404, 413...): full details go to the server log only.
    console.error(e);
    throw new AssistantUnavailable(`The Claude API rejected the request (HTTP ${e.status ?? "?"}). Details are in the API log.`);
  }
  throw e;
}

export interface UsageTotals { input_tokens: number; output_tokens: number; cache_read_input_tokens: number; cache_creation_input_tokens: number }

export const emptyUsage = (): UsageTotals => ({ input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 });

export function addUsage(total: UsageTotals, u: Message["usage"]): UsageTotals {
  total.input_tokens += u.input_tokens ?? 0;
  total.output_tokens += u.output_tokens ?? 0;
  total.cache_read_input_tokens += u.cache_read_input_tokens ?? 0;
  total.cache_creation_input_tokens += u.cache_creation_input_tokens ?? 0;
  return total;
}
