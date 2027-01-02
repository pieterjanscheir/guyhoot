import { useState } from "react";
import { device, parsed } from "@/lib/storage";

const KEY = "guyhoot:hidden";
const DAY = 24 * 60 * 60 * 1000;
type Hidden = Record<string, { at: number; words: string[] }>;

const read = (): Hidden => parsed(device.getItem(KEY)) ?? {};

/** What the host clicked away: not every joke is fit for a big screen. Stays gone when that screen is opened again. */
export function useHidden(pin: string, question: string): [Set<string>, (word: string) => void] {
  const key = `${pin}:${question}`;
  const [hidden, setHidden] = useState(() => new Set(read()[key]?.words));
  return [hidden, (word) => {
    const next = new Set(hidden).add(word);
    // Games are gone after a day, and so is this.
    const recent = Object.entries(read()).filter(([, one]) => Date.now() - one.at < DAY);
    device.setItem(KEY, JSON.stringify({ ...Object.fromEntries(recent), [key]: { at: Date.now(), words: [...next] } }));
    setHidden(next);
  }];
}
