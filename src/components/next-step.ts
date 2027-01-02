import { useCallback, useLayoutEffect, useRef, useState } from "react";
import type { Text } from "@/lib/dutch";
import type { Phase } from "@/lib/types";

const NEXT: Record<Phase, Text | null> = {
  lobby: "Start",
  ready: "Skip ahead",
  question: "Close question",
  reveal: "Standings",
  standings: "Next question",
  finished: null,
};

/** What the button that moves the game on says, on the big screen and on the remote control. */
export function nextStep({ phase, index, total, scored }: { phase: Phase; index: number; total: number; scored: boolean }): Text | null {
  if (phase !== "reveal") return NEXT[phase];
  if (index >= total - 1) return "Final results";
  return scored ? NEXT.reveal : "Next";
}

/** Long enough to see that the button now says something else. */
const HOLD_MS = 800;

/**
 * The button that moves the game on stays in its place and gets another meaning. When the clock or the last
 * answer just changed it, a finger already on its way would skip the answer. So it waits a moment, unless
 * this very button made the change. `held` belongs on the button, so it is no secret either.
 */
export function useNext(step: string, act: () => Promise<void>): { next: () => void; held: boolean } {
  const [held, setHeld] = useState(false);
  const own = useRef(true);
  useLayoutEffect(() => {
    const mine = own.current;
    own.current = false;
    setHeld(!mine);
    if (mine) return;
    const timer = setTimeout(() => setHeld(false), HOLD_MS);
    return () => clearTimeout(timer);
  }, [step]);
  const next = useCallback(() => {
    if (held) return;
    own.current = true;
    void act();
  }, [held, act]);
  return { next, held };
}
