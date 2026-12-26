/** The list under a shared quiz, for people who play it alone. Pure rules, shared with the server. */
import { readable, shortName } from "./engine";
import type { Look } from "./types";

export type Score = { name: string; look: Look; right: number; total: number };
/** `player` is a secret of the browser that played, so it can improve its own lines and nobody else's. */
export type ScoreEntry = Score & { player: string; at: number };

export const MAX_SCORES = 100;

export const LIST_CLOSED = "The list is closed.";
const DAY = 24 * 60 * 60 * 1000;

/** The last moment of a day, on the clock of whoever asks. Not a multiple of 24 hours: the clock changes twice a year. */
export function endOfDay(now: number, daysLater: number): number {
  const day = new Date(now);
  day.setDate(day.getDate() + daysLater);
  return day.setHours(23, 59, 59, 999);
}

/** Names are kept for a month, so a later deadline would lose the first ones. */
export const possibleDeadline = (at: number, now: number) => Number.isInteger(at) && at > now && at < now + 30 * DAY;

const share = (s: Score) => s.right / s.total;
/** Best first; who got there first stays above. */
const byRank = (a: ScoreEntry, b: ScoreEntry) => share(b) - share(a) || a.at - b.at;

/** What a phone sends is not to be trusted. Null when it makes no sense. */
export function cleanScore({ name, look, right, total }: Score): Score | null {
  const short = shortName(name.trim());
  const whole = Number.isInteger(right) && Number.isInteger(total) && right >= 0 && right <= total && total >= 1 && total <= 100;
  return readable(short) && whole ? { name: short, look, right, total } : null;
}

/** What the owner of the list sees of a line, which is all there is to point at it. */
export const sameLine = (a: Omit<Score, "look">, b: Omit<Score, "look">) => a.name === b.name && a.right === b.right && a.total === b.total;

/** One tablet can go round a class, so the name counts too. */
const same = (a: ScoreEntry, b: ScoreEntry) => a.player === b.player && a.name.toLowerCase() === b.name.toLowerCase();

/** The list with this entry in it. A second try only counts when it is better. */
export function addScore(all: ScoreEntry[], entry: ScoreEntry): ScoreEntry[] {
  const mine = all.find((s) => same(s, entry));
  if (mine && share(mine) >= share(entry)) return all;
  return [...all.filter((s) => s !== mine), entry].sort(byRank).slice(0, MAX_SCORES);
}

/** For everyone with the link, so without the secrets. */
export const publicScores = (all: ScoreEntry[]): Score[] =>
  all.toSorted(byRank).map(({ name, look, right, total }) => ({ name, look, right, total }));
