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
export function nextStep({ phase, index, total, slide }: { phase: Phase; index: number; total: number; slide: boolean }): Text | null {
  if (phase !== "reveal") return NEXT[phase];
  if (index >= total - 1) return "Final results";
  return slide ? "Next" : NEXT.reveal;
}
