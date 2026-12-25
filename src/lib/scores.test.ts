import { expect, it } from "vitest";
import { addScore, cleanScore, MAX_SCORES, publicScores, type ScoreEntry } from "./scores";

const look = { body: 0, eyes: 0, hat: 0 };
const entry = (player: string, right: number, at: number, total = 10): ScoreEntry => ({ player, name: player, look, right, total, at });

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
  for (const bad of [{ name: " " }, { right: 4 }, { right: -1 }, { right: 1.5 }, { right: NaN }, { right: 0, total: 0 }, { total: 101 }, { total: 3.5 }])
    expect(cleanScore({ ...ok, ...bad }), JSON.stringify(bad)).toBeNull();
});
