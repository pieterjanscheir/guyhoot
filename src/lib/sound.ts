"use client";
/** Every sound is synthesised here, so there are no audio files to ship. */
import { useEffect, useSyncExternalStore } from "react";
import { device } from "./storage";

const MUTED = "guyhoot:muted";
const MUSIC = "guyhoot:music";
const READER = "guyhoot:reader";
let ctx: AudioContext | null = null;
const listeners = new Set<() => void>();

const isMuted = () => device.getItem(MUTED) === "1";
const wantsReader = () => device.getItem(READER) === "1";
const wantsMusic = () => device.getItem(MUSIC) === "1";

/** A choice kept in this browser, the same in all its tabs. */
function useSwitch(key: string, read: () => boolean): [boolean, () => void] {
  const on = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      window.addEventListener("storage", l); // Another tab changed it.
      return () => {
        listeners.delete(l);
        window.removeEventListener("storage", l);
      };
    },
    read,
    () => false,
  );
  return [
    on,
    () => {
      device.setItem(key, on ? "0" : "1");
      listeners.forEach((l) => l());
    },
  ];
}

export const useMuted = () => useSwitch(MUTED, isMuted);
export const useWantsReader = () => useSwitch(READER, wantsReader);
export const useWantsMusic = () => useSwitch(MUSIC, wantsMusic);

function note(freq: number, at: number, length: number, volume: number, type: OscillatorType = "sine", bendTo?: number) {
  if (!ctx) return;
  const t = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (bendTo) osc.frequency.exponentialRampToValueAtTime(bendTo, t + length);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + length + 0.05);
}

const sounds = {
  splash: () => { note(620, 0, 0.16, 0.2, "sine", 180); note(300, 0.13, 0.12, 0.14, "sine", 720); note(420, 0.26, 0.14, 0.1, "sine", 980); },
  join: () => note(520, 0, 0.14, 0.12, "triangle", 780),
  tick: () => note(900, 0, 0.05, 0.05, "square"),
  tap: () => note(300, 0, 0.09, 0.14, "triangle", 420),
  right: () => [523, 659, 784].forEach((f, i) => note(f, i * 0.09, 0.32, 0.14, "triangle")),
  wrong: () => { note(247, 0, 0.24, 0.13, "triangle", 208); note(196, 0.2, 0.4, 0.13, "triangle", 156); },
  finale: () => [392, 494, 587, 784, 988].forEach((f, i) => note(f, i * 0.13, 0.6, 0.12, "triangle")),
};

export function play(name: keyof typeof sounds) {
  sing(sounds[name]);
}

function sing(tune: () => void) {
  if (typeof window === "undefined" || isMuted()) return;
  try {
    ctx ??= new AudioContext();
    // Before the first tap browsers refuse to play; stay silent then.
    // An iPhone also stops it for a call or a locked screen, and calls that "interrupted".
    if (ctx.state !== "running") void ctx.resume().catch(() => {});
    tune();
  } catch {
    /* no audio available */
  }
}

/** Notes that sound well together in any order. */
const SCALE = [220, 262, 294, 330, 392, 440, 524, 588];
const BASS = [110, 110, 131, 98];

/** Quiet music that wanders and never repeats. Slow while people come in, quicker while they think. */
export function useMusic(mood: "waiting" | "thinking" | null) {
  useEffect(() => {
    if (!mood) return;
    const beat = mood === "waiting" ? 0.62 : 0.36;
    let step = 0;
    let at = 3;
    const timer = setInterval(() => {
      // A tab in the background would save up notes and play them all at once.
      // So would one that has not been touched yet: start the sound, but keep quiet until it runs.
      if (document.visibilityState === "hidden") return;
      if (ctx?.state !== "running") return sing(() => {});
      sing(() => {
        if (step % 8 === 0) note(BASS[(step / 8) % BASS.length]!, 0, beat * 6, 0.07);
        at = Math.min(SCALE.length - 1, Math.max(0, at + Math.floor(Math.random() * 5) - 2));
        if (step % 2 === 0 || Math.random() < 0.4) note(SCALE[at]!, 0, beat * 1.8, 0.035, "triangle");
      });
      step++;
    }, beat * 1000);
    return () => clearInterval(timer);
  }, [mood]);
}
