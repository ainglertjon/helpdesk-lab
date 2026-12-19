// Voice mode: the switch between the voice-first interface and the plain one, plus the small rules the
// voice interface follows. Pure functions so they can be tested without a browser.

/** Cookie that remembers the switch per browser. */
export const VOICE_COOKIE = "hl_voice";
export const VOICE_COOKIE_MAX_AGE = 365 * 24 * 60 * 60; // a year, in seconds

/**
 * Voice is off unless this browser turned it on. Off is the default because the browser's speech
 * recognition sends microphone audio to the browser vendor (Google in Chrome, Microsoft in Edge).
 */
export function voiceOn(cookieValue: string | undefined | null): boolean {
  return cookieValue === "on";
}

/** Seconds the ticket assistant waits after dictation ends before sending, so the agent can cancel or edit. */
export const AUTO_SEND_SECONDS = 3;

/**
 * The instruction box is emptied when a request is sent, so anything said or typed meanwhile is new.
 * If the request fails, the sent text comes back in front of that new text, so no work is lost.
 */
export function restoreInstruction(sent: string, current: string): string {
  return current.trim() ? `${sent} ${current}` : sent;
}

/**
 * Push-to-talk is Alt+V, held. Matched on the physical key (`code`), because on a Mac Option+V types "√"
 * and `key` would never be "v". Ctrl, Meta and Shift combinations are left to the browser.
 */
export function isPushToTalk(e: { code: string; altKey: boolean; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }): boolean {
  return e.code === "KeyV" && e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey;
}

/** Releasing either half of the shortcut ends push-to-talk. */
export function endsPushToTalk(e: { code: string; key: string }): boolean {
  return e.code === "KeyV" || e.key === "Alt";
}

/**
 * How long a demo call line stays on screen before the next one when it isn't read aloud: roughly reading
 * speed, so the call assistant sees the call unfold the same way as with audio.
 */
export function silentLineDelayMs(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.min(6000, Math.max(1200, words * 300));
}
