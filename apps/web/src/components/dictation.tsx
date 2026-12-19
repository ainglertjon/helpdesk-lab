"use client";
// Browser speech recognition (Web Speech API). Works in Chrome and Edge; Firefox has none, Safari is partial.
// Audio goes to the browser vendor's recognizer, not to this app. Nothing is recorded or stored here.
import { useCallback, useEffect, useRef, useState } from "react";

interface RecognitionResult { isFinal: boolean; 0: { transcript: string } }
interface RecognitionEvent { resultIndex: number; results: ArrayLike<RecognitionResult> }
interface Recognition {
  continuous: boolean; interimResults: boolean; lang: string;
  onresult: ((e: RecognitionEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const ERRORS: Record<string, string> = {
  "not-allowed": "Microphone access was blocked. Allow it in the browser's site settings.",
  "service-not-allowed": "Speech recognition isn't allowed in this browser.",
  "no-speech": "Didn't hear anything. Try again closer to the microphone.",
  "audio-capture": "No microphone found.",
  network: "Speech recognition needs a network connection.",
};

/**
 * Dictation. `onFinal` gets each finished phrase; `interim` is the phrase still being heard.
 * `continuous` keeps listening (and restarts after the browser's own timeouts) until stop() is called.
 */
export function useDictation({ onFinal, continuous = false }: { onFinal: (text: string) => void; continuous?: boolean }) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState("");
  const rec = useRef<Recognition | null>(null);
  const wanted = useRef(false);
  const final = useRef(onFinal);
  final.current = onFinal;

  useEffect(() => setSupported(recognitionCtor() !== null), []);

  // begin() starts a recognizer; the restart after the browser's own timeout uses it too, so it keeps any error shown.
  const begin = useCallback(() => {
    const Ctor = recognitionCtor();
    if (!Ctor || rec.current) return;
    const r = new Ctor();
    r.continuous = continuous;
    r.interimResults = true;
    r.lang = "en-US";
    r.onresult = (e) => {
      let pending = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i]!;
        if (res.isFinal) { const t = res[0].transcript.trim(); if (t) final.current(t); } else pending += res[0].transcript;
      }
      setInterim(pending);
    };
    r.onerror = (e) => {
      if (e.error !== "aborted") setError(ERRORS[e.error] ?? `Speech recognition error: ${e.error}`);
      // Only silence and our own stop are worth restarting after; anything else (blocked, no mic, network) would loop.
      if (e.error !== "no-speech" && e.error !== "aborted") wanted.current = false;
    };
    r.onend = () => {
      rec.current = null;
      setInterim("");
      if (wanted.current && continuous) { begin(); return; } // the browser stops on silence; keep going
      wanted.current = false;
      setListening(false);
    };
    wanted.current = true;
    rec.current = r;
    r.start();
    setListening(true);
  }, [continuous]);

  const start = useCallback(() => { setError(""); begin(); }, [begin]);

  const stop = useCallback(() => { wanted.current = false; rec.current?.stop(); }, []);

  // cancel() drops the phrase still being heard: abort() delivers no further result, unlike stop().
  const cancel = useCallback(() => { wanted.current = false; rec.current?.abort(); }, []);

  useEffect(() => () => { wanted.current = false; rec.current?.stop(); }, []);

  return { supported, listening, interim, error, start, stop, cancel };
}

/** Read text aloud with the browser's speech synthesis. Returns a promise that settles when done. */
export function speak(text: string, opts: { voiceIndex?: number; rate?: number } = {}): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) { resolve(); return; }
    const u = new SpeechSynthesisUtterance(text);
    const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.startsWith("en"));
    if (voices.length && opts.voiceIndex !== undefined) u.voice = voices[opts.voiceIndex % voices.length]!;
    u.rate = opts.rate ?? 1.05;
    u.onend = () => resolve();
    u.onerror = () => resolve();
    window.speechSynthesis.speak(u);
  });
}

export const stopSpeaking = () => { if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel(); };

export function MicButton({ listening, supported, onStart, onStop, label = "Dictate", large = false }: {
  listening: boolean; supported: boolean; onStart: () => void; onStop: () => void; label?: string; large?: boolean;
}) {
  if (!supported) return <span className="small muted" title="Use Chrome or Edge for voice input">Voice input isn't available in this browser</span>;
  return (
    <button type="button" className={`mic${large ? " mic-lg" : ""}${listening ? " on" : ""}`} onClick={listening ? onStop : onStart} aria-pressed={listening}>
      <span className="mic-dot" aria-hidden="true" />{listening ? "Stop listening" : label}
    </button>
  );
}
