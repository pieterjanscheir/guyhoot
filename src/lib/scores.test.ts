import { expect, it } from "vitest";
import { addScore, cleanScore, endOfDay, MAX_SCORES, possibleDeadline, publicScores, type ScoreEntry } from "./scores";

const look = { body: 0, eyes: 0, hat: 0 };
const entry = (player: string, right: number, at: number, total = 10): ScoreEntry => ({ player, name: player, look, right, total, at });

it("closes at the end of a day in the next month", () => {
  const now = new Date(2026, 11, 25, 13, 46).getTime();
  expect(endOfDay(now, 0)).toBe(new Date(2026, 11, 25, 23, 59, 59, 999).getTime());
  expect(endOfDay(now, 7)).toBe(new Date(2027, 0, 1, 23, 59, 59, 999).getTime());
  expect([0, 27].every((n) => possibleDeadline(endOfDay(now, n), now))).toBe(true);
  expect([now, now - 1, now + 0.5, NaN, endOfDay(now, 30)].some((at) => possibleDeadline(at, now))).toBe(false);
});

it("ranks by share of right answers, then by who was first", () => {
  const all = [entry("a", 5, 3), entry("b", 9, 2), entry("c", 5, 1), entry("d", 4, 4, 4)].reduce(addScore, []);
  expect(publicScores(all).map((s) => s.name)).toEqual(["d", "b", "c", "a"]);
  expect(JSON.stringify(publicScores(all))).not.toMatch(/player|"at"/);
});

it("keeps the best try of everyone", () => {
  const all = [entry("a", 5, 1)];
  expect(addScore(all, entry("a", 5, 2))).toBe(all);
  expect(addScore(all, entry("a", 4, 2))).toBe(all);
  expect(addScore(all, entry("a", 6, 2))).toEqual([entry("a", 6, 2)]);
});

it("has room for a hundred, and the worst goes first", () => {
  const all = Array.from({ length: MAX_SCORES }, (_, i) => entry(`p${i}`, 5, i)).reduce(addScore, []);
  expect(addScore(all, entry("late", 5, 999)).map((s) => s.player)).not.toContain("late");
  const better = addScore(all, entry("late", 6, 999));
  expect([better.length, better[0]!.player, better.some((s) => s.player === "p99")]).toEqual([MAX_SCORES, "late", false]);
});

it("refuses what cannot be a score", () => {
  const ok = { name: "  Ann of the very long name ", look, right: 3, total: 3 };
  expect(cleanScore(ok)).toEqual({ ...ok, name: "Ann of the very " });
  expect(cleanScore({ ...ok, right: 0, total: 1 })).not.toBeNull();
  expect(cleanScore({ ...ok, right: 100, total: 100 })).not.toBeNull();
  for (const bad of [{ name: " " }, { name: "\u200b" }, { right: 4 }, { right: -1 }, { right: 1.5 }, { right: NaN }, { right: 0, total: 0 }, { total: 101 }, { total: 3.5 }])
    expect(cleanScore({ ...ok, ...bad }), JSON.stringify(bad)).toBeNull();
});

it("gives everyone in a class with one tablet a line", () => {
  const one = (name: string, right: number, at: number): ScoreEntry => ({ ...entry("tablet", right, at), name });
  const all = [one("Emma", 5, 1), one("Noah", 7, 2), one("Lotte", 2, 3), one("EMMA", 6, 4)].reduce(addScore, []);
  expect(all.map((s) => [s.name, s.right])).toEqual([["Noah", 7], ["EMMA", 6], ["Lotte", 2]]);
});
