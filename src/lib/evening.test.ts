import { expect, it } from "vitest";
import { evening } from "./engine";
import type { Phase, Player } from "./types";

const HOUR = 3600_000;
const now = 100 * HOUR;
const p = (name: string, score: number, bot = false) => ({ name, score, bot, look: { body: score, eyes: 0, hat: 0 } }) as Player;
const game = (pin: string, ago: number, players: Player[], phase: Phase = "finished") => ({ pin, phase, phaseStartedAt: now - ago, players });
const last = game("3", 0, [p("Ann", 100), p("Bo", 300)]);

it("adds up the rounds of one evening by name", () => {
  const board = evening(last, [last, game("2", HOUR, [p("ann", 250), p("Cy", 300)]), game("1", 2 * HOUR, [p("Bo", 20)])]);
  expect(board.rounds).toBe(3);
  expect(board.standings.map((s) => [s.rank, s.name, s.score, s.rounds])).toEqual([[1, "Ann", 350, 2], [2, "Bo", 320, 2], [3, "Cy", 300, 1]]);
  // Name and owl as they were last.
  expect(board.standings[0]!.look.body).toBe(100);
});

it("shares a rank after a tie, and leaves practice otters out", () => {
  const board = evening(last, [last, game("2", HOUR, [p("Ann", 200), p("Dee", 40), p("Otis", 900, true)])]);
  expect(board.standings.map((s) => [s.rank, s.name])).toEqual([[1, "Ann"], [1, "Bo"], [3, "Dee"]]);
});

it("counts only finished games of the hours before this one", () => {
  const others = [game("a", 6 * HOUR, [p("Ann", 1)]), game("b", HOUR, [p("Ann", 1)], "standings"), game("c", -1, [p("Ann", 1)]), game("d", HOUR, []), game("e", HOUR, [p("Otis", 900, true)])];
  expect(evening(last, [last, ...others]).rounds).toBe(1);
  expect(evening(last, [last, game("a", 6 * HOUR - 1, [p("Ann", 1)])]).rounds).toBe(2);
});
