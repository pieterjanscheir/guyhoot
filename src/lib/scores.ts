/** The list under a shared quiz, for people who play it alone. Pure rules, shared with the server. */
import { MAX_NAME } from "./engine";
import type { Look } from "./types";

export type Score = { name: string; look: Look; right: number; total: number };
/** `player` is a secret of the browser that played, so it can improve its own line and nobody else's. */
export type ScoreEntry = Score & { player: string; at: number };

export const MAX_SCORES = 100;

const share = (s: Score) => s.right / s.total;
/** Best first; who got there first stays above. */
const byRank = (a: ScoreEntry, b: ScoreEntry) => share(b) - share(a) || a.at - b.at;

/** What a phone sends is not to be trusted. Null when it makes no sense. */
export function cleanScore({ name, look, right, total }: Score): Score | null {
  const short = name.trim().slice(0, MAX_NAME);
  const whole = Number.isInteger(right) && Number.isInteger(total) && right >= 0 && right <= total && total >= 1 && total <= 100;
  return short && whole ? { name: short, look, right, total } : null;
}

/** The list with this entry in it. A second try only counts when it is better. */
export function addScore(all: ScoreEntry[], entry: ScoreEntry): ScoreEntry[] {
  const mine = all.find((s) => s.player === entry.player);
  if (mine && share(mine) >= share(entry)) return all;
  return [...all.filter((s) => s !== mine), entry].sort(byRank).slice(0, MAX_SCORES);
}

/** For everyone with the link, so without the secrets. */
export const publicScores = (all: ScoreEntry[]): Score[] =>
  all.toSorted(byRank).map(({ name, look, right, total }) => ({ name, look, right, total }));
