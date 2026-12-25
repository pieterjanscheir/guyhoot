import type { Text } from "./dutch";
import type { Phase } from "./types";

/** Reactions a phone can send to the big screen. Only add at the end: they travel as an index. */
export const CHEERS: { mark: string; name: Text }[] = [
  { mark: "👏", name: "Applause" },
  { mark: "😂", name: "Laughing" },
  { mark: "😮", name: "Surprised" },
  { mark: "🔥", name: "On fire" },
  { mark: "❤️", name: "Heart" },
];

/** The latest reaction of one player. */
export type Cheer = { player: string; kind: number; at: number };

const GAP_MS = 1500;

/** Never while people are thinking. */
export const cheerable = (phase: Phase): boolean => phase !== "ready" && phase !== "question";

/** Whether to pass one on. Too soon after the previous one is silently dropped. */
export function accepts(phase: Phase, kind: number, previous: number | undefined, now: number): boolean {
  return cheerable(phase) && kind in CHEERS && (previous === undefined || now - previous >= GAP_MS);
}

/** What a phone can say about the quiz afterwards. Only add at the end: they travel as an index. */
export const OPINIONS: { mark: string; name: Text }[] = [
  { mark: "🤩", name: "Great" },
  { mark: "🙂", name: "Nice" },
  { mark: "🥱", name: "Not my thing" },
];

export const accepted = (phase: Phase, opinion: number): boolean => phase === "finished" && opinion in OPINIONS;

/** How often each of them was given. */
export const tally = (given: number[]): number[] => OPINIONS.map((_, i) => given.filter((n) => n === i).length);
