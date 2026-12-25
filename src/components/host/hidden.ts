import { useState } from "react";

/** What the host clicked away: not every joke is fit for a big screen. Stays gone after a refresh. */
export function useHidden(pin: string, question: string): [Set<string>, (word: string) => void] {
  const key = `guyhoot:hidden:${pin}:${question}`;
  const [hidden, setHidden] = useState(() => new Set<string>(JSON.parse(sessionStorage.getItem(key) ?? "[]")));
  return [hidden, (word) => {
    const next = new Set(hidden).add(word);
    sessionStorage.setItem(key, JSON.stringify([...next]));
    setHidden(next);
  }];
}
