"use client";
// Voice mode for the whole app. The layout reads the cookie on the server and passes the value in, so the
// first render already shows the right interface (no flash of the other one). The switch updates the
// context at once and saves the choice with a server action. The provider stays mounted across client
// navigation, so its state is the truth for this tab; the cookie only seeds the next full load.
import { createContext, useContext, useEffect, useState, useTransition, type ReactNode } from "react";
import { setVoiceModeAction } from "@/app/actions";
import { stopSpeaking } from "@/components/dictation";

const VoiceContext = createContext<{ on: boolean; set: (on: boolean) => void; saveError: boolean }>({ on: false, set: () => {}, saveError: false });

/** True when voice mode is on. Components hide every microphone and speech control when it's false. */
export const useVoiceMode = () => useContext(VoiceContext).on;

export function VoiceProvider({ initial, children }: { initial: boolean; children: ReactNode }) {
  const [on, setOn] = useState(initial);
  const [saveError, setSaveError] = useState(false);
  const [, startTransition] = useTransition();
  const set = (next: boolean) => {
    if (!next) stopSpeaking();
    // The switch keeps its new position even if saving fails: off stays off.
    setOn(next);
    setSaveError(false);
    startTransition(async () => {
      try { await setVoiceModeAction(next); } catch { setSaveError(true); }
    });
  };
  return <VoiceContext.Provider value={{ on, set, saveError }}>{children}</VoiceContext.Provider>;
}

function speechRecognitionAvailable() {
  const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
  return Boolean(w.SpeechRecognition ?? w.webkitSpeechRecognition);
}

export function VoiceSwitch() {
  const { on, set, saveError } = useContext(VoiceContext);
  // Unknown until mounted: the server can't tell which browser this is.
  const [supported, setSupported] = useState<boolean | null>(null);
  useEffect(() => setSupported(speechRecognitionAvailable()), []);
  const note = supported === false
    ? "Voice input needs Chrome or Edge. Answers can still be read aloud here."
    : "Speech is recognized by your browser's provider (Google in Chrome, Microsoft in Edge): microphone audio leaves this computer while you speak.";
  return (
    <>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        className={on ? "voice-switch on" : "voice-switch"}
        onClick={() => set(!on)}
        title={note}
      >
        <span className="voice-track" aria-hidden="true"><span className="voice-thumb" /></span>
        Voice {on ? "on" : "off"}
      </button>
      {saveError ? <span role="alert" className="small msg-bad">Couldn't save the voice setting; voice is {on ? "on" : "off"} in this tab only.</span> : null}
    </>
  );
}
