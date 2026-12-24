"use client";
/** Every sound is synthesised here, so there are no audio files to ship. */
import { useSyncExternalStore } from "react";

const KEY = "guyhoot:muted";
let ctx: AudioContext | null = null;
const listeners = new Set<() => void>();

const isMuted = () => localStorage.getItem(KEY) === "1";

export function useMuted(): [boolean, () => void] {
  const muted = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      window.addEventListener("storage", l); // Another tab changed it.
      return () => {
        listeners.delete(l);
        window.removeEventListener("storage", l);
      };
    },
    isMuted,
    () => false,
  );
  return [
    muted,
    () => {
      localStorage.setItem(KEY, muted ? "0" : "1");
      listeners.forEach((l) => l());
    },
  ];
}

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
  hoot: () => { note(392, 0, 0.18, 0.2, "sine", 330); note(370, 0.26, 0.5, 0.24, "sine", 277); },
  join: () => note(520, 0, 0.14, 0.12, "triangle", 780),
  tick: () => note(900, 0, 0.05, 0.05, "square"),
  tap: () => note(300, 0, 0.09, 0.14, "triangle", 420),
  right: () => [523, 659, 784].forEach((f, i) => note(f, i * 0.09, 0.32, 0.14, "triangle")),
  wrong: () => { note(247, 0, 0.24, 0.13, "triangle", 208); note(196, 0.2, 0.4, 0.13, "triangle", 156); },
  finale: () => [392, 494, 587, 784, 988].forEach((f, i) => note(f, i * 0.13, 0.6, 0.12, "triangle")),
};

export function play(name: keyof typeof sounds) {
  if (typeof window === "undefined" || isMuted()) return;
  try {
    ctx ??= new AudioContext();
    // Before the first tap browsers refuse to play; stay silent then.
    if (ctx.state === "suspended") void ctx.resume();
    sounds[name]();
  } catch {
    /* no audio available */
  }
}
