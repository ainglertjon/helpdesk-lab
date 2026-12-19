import { describe, expect, it } from "vitest";
import { endsPushToTalk, isPushToTalk, restoreInstruction, silentLineDelayMs, voiceOn } from "./voice.js";

const key = (code: string, mods: Partial<{ altKey: boolean; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }> = {}) =>
  ({ code, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, ...mods });

describe("voiceOn", () => {
  it("is off for a browser that never chose", () => {
    expect(voiceOn(undefined)).toBe(false);
    expect(voiceOn(null)).toBe(false);
    expect(voiceOn("")).toBe(false);
  });
  it("is on only for the exact value the switch writes", () => {
    expect(voiceOn("on")).toBe(true);
    expect(voiceOn("off")).toBe(false);
    expect(voiceOn("ON")).toBe(false);
    expect(voiceOn("true")).toBe(false);
    expect(voiceOn("on ")).toBe(false);
  });
});

describe("push-to-talk", () => {
  it("starts on Alt+V by physical key, whatever character it types", () => {
    expect(isPushToTalk(key("KeyV", { altKey: true }))).toBe(true);
  });
  it("ignores V without Alt, and Alt+V with other modifiers", () => {
    expect(isPushToTalk(key("KeyV"))).toBe(false);
    expect(isPushToTalk(key("KeyV", { altKey: true, ctrlKey: true }))).toBe(false);
    expect(isPushToTalk(key("KeyV", { altKey: true, metaKey: true }))).toBe(false);
    expect(isPushToTalk(key("KeyV", { altKey: true, shiftKey: true }))).toBe(false);
    expect(isPushToTalk(key("KeyB", { altKey: true }))).toBe(false);
  });
  it("ends when either V or Alt is released", () => {
    expect(endsPushToTalk({ code: "KeyV", key: "√" })).toBe(true);
    expect(endsPushToTalk({ code: "AltLeft", key: "Alt" })).toBe(true);
    expect(endsPushToTalk({ code: "AltRight", key: "Alt" })).toBe(true);
    expect(endsPushToTalk({ code: "KeyB", key: "b" })).toBe(false);
  });
});

describe("restoreInstruction", () => {
  it("puts the sent text back when nothing new was added", () => {
    expect(restoreInstruction("set priority high", "")).toBe("set priority high");
    expect(restoreInstruction("set priority high", "  ")).toBe("set priority high");
  });
  it("keeps what was said or typed during the request, after the sent text", () => {
    expect(restoreInstruction("set priority high", "and add a note")).toBe("set priority high and add a note");
  });
});

describe("silentLineDelayMs", () => {
  it("scales with the number of words", () => {
    expect(silentLineDelayMs("one two three four five six seven eight")).toBe(2400);
  });
  it("gives short lines time to be read and caps long ones", () => {
    expect(silentLineDelayMs("Hi.")).toBe(1200);
    expect(silentLineDelayMs("")).toBe(1200);
    expect(silentLineDelayMs(Array(100).fill("word").join(" "))).toBe(6000);
  });
});
