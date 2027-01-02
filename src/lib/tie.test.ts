import { describe, expect, it } from "vitest";
import { bubbles } from "./bubbles";
import * as e from "./engine";
import { newQuestion } from "./quiz";
import type { Game, Question } from "./types";

const asked: Question = { ...newQuestion("choice"), id: "1", prompt: "?", options: [{ id: "a", text: "A" }, { id: "b", text: "B" }], correct: ["a"] };
const look = { body: 0, eyes: 0, hat: 0 };
const say = (g: Game, playerId: string, now: number, choices: string[], text = "", bigHoot = false) =>
  e.answer(g, playerId, { questionId: e.currentQuestion(g)!.id, choices, text, bigHoot }, now);

/** Ann and Bo right, Cas wrong, all at the same moment. */
function level(change: Partial<Game> = {}): Game {
  let g: Game = e.createGame({ id: "q", title: "Q", description: "", emoji: "", updatedAt: 0, questions: [asked] }, "123456", 0);
  for (const name of ["Ann", "Bo", "Cas"]) g = e.join(g, { id: name.toLowerCase(), name, look }, 0);
  g = { ...e.advance(e.advance(g, 0), 0), ...change };
  for (const [id, choice] of [["ann", "a"], ["bo", "a"], ["cas", "b"]] as const) g = say(g, id, 1000, [choice]);
  return g;
}

describe("a tie-breaker", () => {
  it("is only there at the last answer, when a shared first place means something", () => {
    const g = level();
    expect(e.tied(g)).toEqual(["Ann", "Bo"]);
    expect(e.remoteView(g).tied).toEqual(["Ann", "Bo"]);
    for (const change of [{ teams: 2 }, { together: true }, { solo: true }, { phase: "standings" as const }, { index: -1 }]) expect(e.tied({ ...g, ...change })).toEqual([]);
    const nobody = { ...g, players: Object.fromEntries(Object.entries(g.players).map(([id, p]) => [id, { ...p, score: 0 }])) };
    expect(e.tied(nobody)).toEqual([]);
    expect(e.breakTie(nobody, "How many?", 5)).toBe(nobody);
    expect(e.tied({ ...g, players: { ...g.players, ann: { ...g.players.ann!, score: 999 } } })).toEqual([]);
  });

  it("lets only them guess, and gives the closest one shell and nothing else", () => {
    const before = level();
    let g = e.breakTie(before, " How many? ", 2000);
    const q = e.currentQuestion(g)!;
    expect([g.phase, g.index, q.prompt, q.among]).toEqual(["ready", 1, "How many?", ["Ann", "Bo"]]);
    expect(q).toMatchObject({ double: false, seconds: 20, target: bubbles("123456:1").count, image: bubbles("123456:1").image });
    expect(e.currentQuestion(e.breakTie(before, "x".repeat(300), 0))!.prompt).toHaveLength(240);
    expect(e.playerView(g, "cas")!.question!.among).toEqual(["Ann", "Bo"]);
    g = e.advance(g, 2000);
    expect(e.remoteView(g).players).toBe(2);
    expect(() => say(g, "cas", 3000, [], "40")).toThrow("not for you");
    g = say(g, "ann", 3000, [], String(q.target! + 3), true);
    expect(g.phase).toBe("question");
    expect(e.stragglers(g)).toEqual([]);
    expect(g.players.ann!.bigHootOn).toBeNull();
    g = say(g, "bo", 3500, [], String(q.target! - 2));
    expect(g.phase).toBe("reveal");
    expect(g.players.bo).toEqual({ ...before.players.bo, score: before.players.bo!.score + 1, previousRank: 1 });
    expect(g.players.ann).toEqual({ ...before.players.ann, previousRank: 1 });
    expect(g.players.cas).toEqual({ ...before.players.cas, previousRank: 3 });
    expect(Object.values(g.answers[q.id]!).map((a) => [a.correct, a.points])).toEqual([[false, 0], [true, 1]]);
    expect(e.tied(g)).toEqual([]);
    expect(e.setCounts(g, q.id, false)).toBe(g);
    const over = e.advance(g, 9000);
    expect(over.phase).toBe("finished");
    expect(e.ranking(over).map((r) => [r.player.name, r.rank])).toEqual([["Bo", 1], ["Ann", 2], ["Cas", 3]]);
    // Nothing to learn from afterwards.
    expect(e.review(over, "ann")).toHaveLength(1);
    expect(e.report(over)[1]).toMatchObject({ present: 2, answered: 2, correct: 1 });
  });

  it("goes on when they are just as close, or say nothing at all", () => {
    let g = e.advance(e.breakTie(level(), "How many?", 0), 0);
    const { target } = e.currentQuestion(g)!;
    const same = say(say(g, "ann", 1, [], String(target! + 1)), "bo", 2, [], String(target! - 1));
    expect(e.tied(same)).toEqual(["Ann", "Bo"]);
    expect(e.currentQuestion(e.breakTie(same, "How many?", 5))!.id).toBe("tie-2");
    g = e.advance(g, 5);
    expect([g.phase, e.tied(g)]).toEqual(["reveal", ["Ann", "Bo"]]);
  });
});

it("draws as many bubbles as it says, inside the picture and apart from each other", () => {
  const counts = new Set<number>();
  for (let i = 0; i < 200; i++) {
    const { image, count } = bubbles(`seed ${i}`);
    counts.add(count);
    const circles = [...decodeURIComponent(image).matchAll(/cx="(\d+)" cy="(\d+)" r="(\d+)"/g)].map(([, x, y, r]) => [Number(x), Number(y), Number(r)] as const);
    expect(circles).toHaveLength(count);
    expect(count).toBeGreaterThanOrEqual(30);
    expect(count).toBeLessThan(80);
    circles.forEach(([x, y, r], a) => {
      expect(x >= r && y >= r && x + r <= 1200 && y + r <= 800).toBe(true);
      for (const [x2, y2, r2] of circles.slice(a + 1)) expect(Math.hypot(x - x2, y - y2)).toBeGreaterThan(r + r2);
    });
  }
  expect(counts.size).toBeGreaterThan(40);
  expect(bubbles("a")).toEqual(bubbles("a"));
});
