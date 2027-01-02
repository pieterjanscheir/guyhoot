import { describe, expect, it } from "vitest";
import * as e from "./engine";
import { duplicateQuiz, parseQuizFile } from "./quiz";
import { readyMadeQuizzes } from "./ready-made";
import type { Game, Quiz } from "./types";

const look = { body: 0, eyes: 0, hat: 0 };
const base = { double: false, accepted: [], correct: [], options: [], seconds: 10 };
const ab = [{ id: "a", text: "A" }, { id: "b", text: "B" }, { id: "c", text: "C" }];
const quiz: Quiz = {
  id: "q", title: "T", description: "", emoji: "x", updatedAt: 0,
  questions: [
    { ...base, id: "1", type: "choice", prompt: "p", options: ab, correct: ["a"] },
    { ...base, id: "2", type: "choice", prompt: "p", options: ab, correct: ["a", "b"] },
    { ...base, id: "3", type: "text", prompt: "p", accepted: ["Café au lait"] },
    { ...base, id: "4", type: "poll", prompt: "p", options: ab },
  ],
};
const start = (...names: string[]) =>
  names.reduce((g, n, i) => e.join(g, { id: n, name: n, look }, i), e.createGame(quiz, "123456", 0));
const say = (g: Game, id: string, now: number, choices: string[], bigHoot = false, text = "") =>
  e.answer(g, id, { questionId: quiz.questions[g.index]!.id, choices, text, bigHoot }, now);
/** Lobby -> open question at t=10000. */
const open = (g: Game) => e.tick(e.advance(g, 6000), 10000);

describe("joining", () => {
  it("rejects duplicate names, locked and full-text blanks", () => {
    const g = start("Ann");
    expect(() => e.join(g, { id: "x", name: " ann ", look }, 0)).toThrow(/already/);
    expect(() => e.join(g, { id: "x", name: "  ", look }, 0)).toThrow(/name/);
    expect(() => e.join({ ...g, locked: true }, { id: "x", name: "Bo", look }, 0)).toThrow(/door/);
  });
  it("needs a player to start", () => {
    expect(() => e.advance(start(), 0)).toThrow(/player/);
  });
});

it("drops blank accepted answers when a game starts", () => {
  const g = e.createGame({ ...quiz, questions: [{ ...quiz.questions[2]!, accepted: [" ", "Paris"] }] }, "1", 0);
  expect(e.correctLabels(g.quiz.questions[0]!)).toEqual(["Paris"]);
});

describe("a round", () => {
  it("pays the same for a slow answer when speed does not count", () => {
    const round = (calm: boolean) => {
      let g = open(e.setCalm(start("Ann", "Bo"), calm));
      g = say(say(g, "Ann", 10000, ["a"]), "Bo", 15000, ["a"]);
      return [g.players.Ann!.score, g.players.Bo!.score];
    };
    expect(round(true)).toEqual([100, 100]);
    expect(round(false)).toEqual([150, 125]);
    expect(e.setCalm(e.setCalm(start("Ann"), true), false).calm).toBeUndefined();
    expect(() => e.setCalm(open(start("Ann")), true)).toThrow(/rules are fixed/);
  });
  it("stays open twice as long in a game with double time, bonus included", () => {
    const lobby = e.setRoomy(start("Ann", "Bo"), true);
    let g = open(lobby);
    expect(g.phaseEndsAt! - g.phaseStartedAt).toBe(g.quiz.questions[0]!.seconds * 2000);
    expect(e.playerView(g, "Ann")!.question!.seconds).toBe(g.quiz.questions[0]!.seconds * 2);
    // Halfway through the double time is as fast as halfway through the normal one.
    g = say(say(g, "Ann", g.phaseStartedAt + g.quiz.questions[0]!.seconds * 1000, ["a"]), "Bo", g.phaseEndsAt! - 1, ["b"]);
    expect(g.players.Ann!.score).toBe(125);
    expect(e.setRoomy(lobby, false).roomy).toBeUndefined();
    expect(() => e.setRoomy(g, false)).toThrow(/rules are fixed/);
  });
  it("has no prize for the quickest when speed does not count", () => {
    const game = (calm: boolean): Game => {
      const g = e.setCalm(start("Ann"), calm);
      return { ...g, players: { Ann: { ...g.players.Ann!, correctCount: 3, correctMs: 3000 } } };
    };
    expect(e.awards(game(false)).map((a) => a.title)).toEqual(["Quickest paws"]);
    expect(e.awards(game(true))).toEqual([]);
  });
  it("scores speed, closes when everyone answered, and keeps results hidden until then", () => {
    let g = open(start("Ann", "Bo"));
    expect(g.phase).toBe("question");
    g = say(g, "Ann", 10000, ["a"]);
    expect(e.playerView(g, "Ann")!.result).toBeNull();
    expect(e.playerView(g, "Ann")!.me.score).toBe(0);
    expect(JSON.stringify(e.playerView(g, "Ann"))).not.toContain("correct\":[");
    g = say(g, "Bo", 15000, ["b"]);
    expect(g.phase).toBe("reveal");
    expect(g.players.Ann!.score).toBe(150);
    expect(g.players.Bo!.score).toBe(0);
    expect(e.playerView(g, "Bo")!.result).toMatchObject({ correct: false, answers: ["A"] });
  });
  it("ignores second answers and refuses late ones", () => {
    let g = open(start("Ann", "Bo"));
    g = say(g, "Ann", 10000, ["b"]);
    expect(say(g, "Ann", 10001, ["a"])).toBe(g);
    expect(() => say(g, "Bo", 20000 + e.GRACE_MS + 1, ["a"])).toThrow(/late/);
    expect(e.tick(g, 20000).phase).toBe("question");
    expect(e.tick(g, 20000 + e.GRACE_MS).phase).toBe("reveal");
  });
  it("closes when the last unanswered player leaves", () => {
    const g = say(open(start("Ann", "Bo")), "Ann", 10000, ["a"]);
    expect(e.removePlayer(g, "Bo", 11000).phase).toBe("reveal");
  });
  it("plays through all types to the end, with streaks", () => {
    let g = say(open(start("Ann")), "Ann", 20000, ["a"]);
    expect(g.players.Ann!.score).toBe(100);
    const next = (t: number) => e.tick(e.advance(e.advance(g, t), t), t + e.READY_MS);
    g = say(next(30000), "Ann", 44000, ["b", "a"]);
    expect(g.players.Ann!.score).toBe(210);
    g = say(next(50000), "Ann", 64000, [], false, "  cafe AU-lait ");
    expect(g.players.Ann!.score).toBe(330);
    g = say(next(70000), "Ann", 74000, ["c"], true);
    expect(g.players.Ann).toMatchObject({ score: 330, streak: 3, bigHootOn: null });
    g = e.advance(g, 80000);
    expect(g.phase).toBe("finished");
    expect(e.awards(g).map((a) => a.title)).toEqual(["On a roll", "Quickest paws"]);
  });
});

describe("Big Hoot", () => {
  it("doubles a right answer and can be used once", () => {
    let g = say(open(start("Ann")), "Ann", 10000, ["a"], true);
    expect(g.players.Ann!.score).toBe(300);
    g = e.tick(e.advance(e.advance(g, 0), 0), e.READY_MS);
    g = say(g, "Ann", e.READY_MS, ["a", "b"], true);
    expect(g.answers["2"]!.Ann!.bigHoot).toBe(false);
  });
  it("costs shells when wrong but never below zero", () => {
    const g = say(open(start("Ann")), "Ann", 10000, ["b"], true);
    expect(g.players.Ann!.score).toBe(0);
    expect(g.answers["1"]!.Ann!.points).toBe(0);
  });
});

describe("estimates", () => {
  const guess: Quiz = { ...quiz, questions: [{ ...base, id: "n", type: "estimate", prompt: "p", target: 100, unit: "km" }] };
  const play = (...values: string[]) => {
    let g = values.reduce((room, _, i) => e.join(room, { id: `p${i}`, name: `p${i}`, look }, i), e.createGame(guess, "1", 0));
    g = open(g);
    values.forEach((text, i) => { g = e.answer(g, `p${i}`, { questionId: "n", choices: [], text, bigHoot: false }, 12000); });
    return Object.values(g.players).map((p) => p.score);
  };
  it("rewards the closest third, the closest most, and shares ties", () => {
    expect(play("90", "300", "99", "0", "500", "1000")).toEqual([100, 0, 150, 0, 0, 0]);
    expect(play("101", "99", "50")).toEqual([150, 150, 0]);
    expect(play("-5")).toEqual([150]);
  });
  it("refuses text and formats amounts", () => {
    expect(() => play("lots")).toThrow(/number/);
    expect(e.amount(384400, "km")).toBe("384\u202f400 km");
    expect(e.amount(1830)).toBe("1830");
    expect(e.amount(-12.5)).toBe("-12.5");
  });
});

describe("hard questions", () => {
  it("lists what fewer than half got right", () => {
    const g = open(start("Ann", "Bo", "Cy", "Di"));
    const close = (ids: string[]) => e.endGame(ids.reduce((all, id) => say(all, id, 10000, ["b"]), g), 11000);
    const right = (n: number) => e.endGame(["Ann", "Bo", "Cy", "Di"].reduce((all, id, i) => say(all, id, 10000, [i < n ? "a" : "b"]), g), 11000);
    expect(e.hardQuestions(right(2))).toEqual([]);
    expect(e.hardQuestions(right(1))).toHaveLength(1);
    expect(e.hardQuestions(close(["Ann"]))).toHaveLength(1);
    // Late joiners did not get it wrong.
    let late = right(4);
    for (const id of ["1", "2", "3", "4", "5"]) late = { ...late, players: { ...late.players, [id]: { ...late.players.Ann!, id, joinedAt: 99999 } } };
    expect(e.report(late)[0]).toMatchObject({ present: 4, correct: 4 });
    expect(e.hardQuestions(late)).toEqual([]);
  });
});

describe("shuffling", () => {
  it("keeps every question answerable, warm-up polls first, and true above false", () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const sample of readyMadeQuizzes) {
      const before = e.createGame(sample, "1", 0);
      const after = e.shuffle(before, random);
      expect(after.quiz.questions.map((q) => q.id)).not.toEqual(sample.questions.map((q) => q.id));
      expect(after.quiz.questions.map((q) => q.id).sort()).toEqual(sample.questions.map((q) => q.id).sort());
      if (sample.questions[0]!.type === "poll") expect(after.quiz.questions[0]!.id).toBe(sample.questions[0]!.id);
      for (const q of after.quiz.questions) {
        const original = sample.questions.find((o) => o.id === q.id)!;
        expect(e.correctLabels(q).sort()).toEqual(e.correctLabels(original).sort());
        if (q.type === "boolean") expect(q.options).toEqual(original.options);
      }
      expect(before.quiz.questions).toEqual(sample.questions);
    }
    expect(() => e.shuffle(open(start("Ann")), random)).toThrow(/fixed/);
  });
});

describe("autopilot", () => {
  it("moves on by itself until the end", () => {
    let g = e.setAuto(open(start("Ann")), true, 10000);
    expect(g.phaseEndsAt).toBe(20000);
    g = say(g, "Ann", 11000, ["a"]);
    expect(g).toMatchObject({ phase: "reveal", phaseEndsAt: 11000 + e.AUTO_REVEAL_MS });
    expect(e.tick(g, 11001).phase).toBe("reveal");
    const seen = [];
    for (let i = 0; i < 40 && g.phaseEndsAt !== null; i++) {
      g = e.tick(g, g.phaseEndsAt + e.GRACE_MS);
      seen.push(g.phase);
    }
    expect(g.phase).toBe("finished");
    expect(seen.filter((p) => p === "standings")).toHaveLength(3);
  });
  it("can be switched while results are on screen", () => {
    const g = say(open(start("Ann")), "Ann", 11000, ["a"]);
    expect(g.phaseEndsAt).toBeNull();
    const on = e.setAuto(g, true, 50000);
    expect(on.phaseEndsAt).toBe(50000 + e.AUTO_REVEAL_MS);
    expect(e.setAuto(on, false, 51000).phaseEndsAt).toBeNull();
  });
});

describe("teams", () => {
  it("deals players evenly, lets them switch, and averages scores", () => {
    let g = e.setTeams(start("Ann", "Bo", "Cy"), 2);
    expect(Object.values(g.players).map((p) => p.team)).toEqual([0, 1, 0]);
    g = e.join(g, { id: "Di", name: "Di", look }, 9);
    expect(g.players.Di!.team).toBe(1);
    g = e.pickTeam(g, "Cy", 1);
    expect(() => e.pickTeam(g, "Cy", 2)).toThrow(/not playing/);
    g = open(g);
    expect(() => e.pickTeam(g, "Cy", 0)).toThrow(/fixed/);
    for (const id of ["Ann", "Bo", "Cy", "Di"]) g = say(g, id, 10000, [id === "Cy" ? "b" : "a"]);
    expect(e.teamRanking(g)).toEqual([
      { team: 0, players: 1, score: 150, rank: 1 },
      { team: 1, players: 3, score: 100, rank: 2 },
    ]);
  });
  it("names the winning team in the summary, not its best player", () => {
    let g = open(e.setTeams(start("Ann", "Bo", "Cy", "Di"), 2));
    for (const [id, c, big] of [["Ann", "a", true], ["Cy", "b", false], ["Bo", "a", false], ["Di", "a", true]] as const)
      g = say(g, id, 10000, [c], big);
    expect(e.summary(e.endGame(g, 11000))).toMatchObject({ winners: [], winningTeams: [1], players: 4 });
  });
  it("seats someone in the team of the game before, when there is one", () => {
    const lobby = e.setTeams(e.createGame(quiz, "123456", 0), 2);
    const team = (wanted?: number) => e.join(lobby, { id: "x", name: "X", look, team: wanted }, 0).players.x!.team;
    expect([undefined, 0, 1, 2, -1, 0.5, Number.NaN].map(team)).toEqual([0, 0, 1, 0, 0, 0, 0]);
    expect(e.join(e.createGame(quiz, "123456", 0), { id: "x", name: "X", look, team: 1 }, 0).players.x).not.toHaveProperty("team");
  });

  it("can be switched off and ignores empty teams", () => {
    const g = e.setTeams(start("Ann"), 4);
    expect(e.teamRanking(g)).toHaveLength(1);
    const alone = e.setTeams(g, 0);
    expect(e.teamRanking(alone)).toEqual([]);
    expect(alone.players.Ann!.team).toBeUndefined();
    expect(() => e.setTeams(g, 7)).toThrow();
  });
});

it("gives tied players the same rank", () => {
  expect(e.ranking(start("Ann", "Bo")).map((r) => r.rank)).toEqual([1, 1]);
});

describe("quiz files", () => {
  it("ships valid samples that survive copy and export", () => {
    for (const s of readyMadeQuizzes) {
      expect(e.quizProblems(s)).toEqual([]);
      expect(e.quizProblems(duplicateQuiz(s, s.title))).toEqual([]);
      const back = parseQuizFile(JSON.stringify(s))[0]!;
      expect(e.quizProblems(back)).toEqual([]);
      expect(back.questions.map(e.correctLabels)).toEqual(s.questions.map(e.correctLabels));
    }
  });
  it("rejects junk", () => {
    expect(() => parseQuizFile("nope")).toThrow();
    expect(() => parseQuizFile('{"title":"x","questions":[{"type":"evil"}]}')).toThrow();
  });
});

describe("putting things in order", () => {
  const four = ["a", "b", "c", "d"].map((id) => ({ id, text: id.toUpperCase() }));
  const q = { ...base, id: "o", type: "order" as const, prompt: "p", options: four };
  const opened = (names: string[], pin = "123456") =>
    open(names.reduce((g, n, i) => e.join(g, { id: n, name: n, look }, i), e.createGame({ ...quiz, questions: [q] }, pin, 0)));
  const sort = (g: Game, id: string, choices: string[]) => e.answer(g, id, { questionId: "o", choices, text: "", bigHoot: false }, 10000);

  it("is right only when all of it is right", () => {
    let g = opened(["Ann", "Bo"]);
    g = sort(sort(g, "Ann", ["a", "b", "c", "d"]), "Bo", ["a", "b", "d", "c"]);
    expect(g.players.Ann!.score).toBe(150);
    expect(g.players.Bo!.score).toBe(50); // A and B are where they belong.
    expect(e.playerView(g, "Bo")!.result).toMatchObject({ correct: false, answers: ["A", "B", "C", "D"] });
  });
  it("refuses half an order", () => {
    expect(() => sort(opened(["Ann"]), "Ann", ["a", "b", "b", "x"])).toThrow(/all of them/);
  });
  it("never shows the right order first, and every phone the same one", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const pin = String(100000 + i);
      const shown = e.shownOptions(q, pin).map((o) => o.id).join("");
      expect(shown).not.toBe("abcd");
      expect([...shown].sort().join("")).toBe("abcd");
      expect(e.playerView(opened(["Ann"], pin), "Ann")!.question!.options.map((o) => o.id).join("")).toBe(shown);
      seen.add(shown);
    }
    // All 23 wrong orders turn up.
    expect(seen.size).toBe(23);
  });
  it("keeps the right order when the host shuffles", () => {
    const g = e.shuffle(e.createGame({ ...quiz, questions: [q] }, "123456", 0), () => 0);
    expect(g.quiz.questions[0]!.options).toEqual(four);
  });
  it("wants at least three different things", () => {
    const problems = (options: typeof four) => e.quizProblems({ ...quiz, questions: [{ ...q, options }] }).map((p) => p.message).join();
    expect(problems(four)).toBe("");
    expect(problems(four.slice(0, 2))).toMatch(/three/);
    expect(problems([...four.slice(0, 3), { id: "x", text: "a " }])).toMatch(/the same/);
  });
});

it("a word cloud takes a word from everyone and gives no shells", () => {
  const cloud = { ...base, id: "w", type: "cloud" as const, prompt: "p" };
  let g = open(e.join(e.createGame({ ...quiz, questions: [cloud] }, "1", 0), { id: "Ann", name: "Ann", look }, 0));
  const word = (text: string) => e.answer(g, "Ann", { questionId: "w", choices: [], text, bigHoot: true }, 10000);
  expect(() => word("  ")).toThrow(/answer/);
  g = word("x".repeat(100));
  expect(g.answers.w!.Ann).toMatchObject({ text: "x".repeat(e.MAX_WORD), correct: null, points: 0, bigHoot: false });
  expect(e.playerView(g, "Ann")).toMatchObject({ result: { correct: null, answers: [] }, me: { score: 0, bigHootAvailable: true } });
  expect(e.hardQuestions(g)).toEqual([]);
});

describe("extra time", () => {
  it("keeps the question open longer, without extra points for being late", () => {
    let g = e.extend(open(start("Ann", "Bo")), 0, 15000);
    expect(g.phaseEndsAt).toBe(30000);
    g = e.tick(g, 25000);
    expect(g.phase).toBe("question");
    g = e.tick(say(g, "Ann", 29000, ["a"]), 30000 + e.GRACE_MS);
    expect(g.phase).toBe("reveal");
    expect(g.players.Ann!.score).toBe(100);
  });
  it("does nothing once that question is closed", () => {
    const lobby = start("Ann");
    expect(e.extend(lobby, -1, 0)).toBe(lobby);
    const g = open(lobby);
    expect(e.extend(g, 1, 0)).toBe(g);
    const closed = say(g, "Ann", 10000, ["a"]);
    expect(e.extend(closed, 0, 11000)).toBe(closed);
  });
});

it("tells who is just ahead, once results are on screen", () => {
  let g = open(start("Ann", "Bo", "Cy"));
  g = say(say(g, "Ann", 10000, ["a"]), "Bo", 15000, ["a"]);
  expect(e.playerView(g, "Bo")!.ahead).toBeNull();
  g = say(g, "Cy", 15000, ["b"]);
  expect(e.playerView(g, "Ann")!.ahead).toBeNull();
  expect(e.playerView(g, "Bo")!.ahead).toEqual({ name: "Ann", gap: g.players.Ann!.score - g.players.Bo!.score });
  expect(e.playerView(g, "Cy")!.ahead!.name).toBe("Bo");
});

describe("practising alone", () => {
  const near = { ...base, id: "5", type: "estimate" as const, prompt: "p", target: 200 };
  it("has no clock and goes from question to question to the end", () => {
    let g = e.practise({ ...quiz, questions: [quiz.questions[0]!, near] }, "1", 0);
    expect(g).toMatchObject({ phase: "question", phaseEndsAt: null });
    expect(e.tick(g, 1e9)).toBe(g);
    g = e.answer(g, "me", { questionId: "1", choices: ["a"], text: "", bigHoot: false }, 1e6);
    expect(e.playerView(g, "me")!.result!.correct).toBe(true);
    g = e.practiseNext(g, 1e6);
    expect(g).toMatchObject({ phase: "question", phaseEndsAt: null, index: 1 });
    g = e.answer(g, "me", { questionId: "5", choices: [], text: "250", bigHoot: false }, 1e6);
    // In a game the only guess is the closest one. Alone that would always be right.
    expect(e.playerView(g, "me")!.result!.correct).toBe(false);
    expect(e.practiseNext(g, 1e6).phase).toBe("finished");
  });
  it("accepts an estimate within a tenth", () => {
    const g = e.practise({ ...quiz, questions: [near] }, "1", 0);
    const guess = (text: string) => e.playerView(e.answer(g, "me", { questionId: "5", choices: [], text, bigHoot: false }, 5), "me")!.result!.correct;
    expect([guess("180"), guess("220"), guess("179"), guess("221")]).toEqual([true, true, false, false]);
    const year = e.practise({ ...quiz, questions: [{ ...near, target: 1989 }] }, "1", 0);
    const when = (text: string) => e.playerView(e.answer(year, "me", { questionId: "5", choices: [], text, bigHoot: false }, 5), "me")!.result!.correct;
    expect([when("1980"), when("1999"), when("1978"), when("1800")]).toEqual([true, true, false, false]);
  });
});

it("does not seat two names that look the same", () => {
  expect(() => start("Zo\u00EB", "Zoe\u0308")).toThrow("already");
  expect(() => start("\u2800")).toThrow("Pick a name");
});

it("gives equally close guesses the same, whatever a computer makes of 1.8 - 1.7", () => {
  for (const [target, low, high] of [[1.7, "1.6", "1.8"], [0.3, "0.2", "0.4"], [9.8, "9.7", "9.9"], [10, "9.9", "10.1"], [1_000_000.1, "1000000", "1000000.2"], [0, "-3", "3"]] as const) {
    const guess = { ...quiz, questions: [{ ...base, id: "1", type: "estimate" as const, prompt: "p", target }] };
    let g = open(["Ann", "Bo"].reduce((all, n) => e.join(all, { id: n, name: n, look }, 0), e.createGame(guess, "123456", 0)));
    for (const [id, text] of [["Ann", low], ["Bo", high]] as const) g = e.answer(g, id, { questionId: "1", choices: [], text, bigHoot: false }, 11_000);
    expect(g.players.Ann!.score, String(target)).toBeGreaterThan(0);
    expect(g.players.Bo!.score, String(target)).toBe(g.players.Ann!.score);
  }
  expect([e.distance(0, 0), e.distance(5, 5), e.distance(1e30, 0), e.distance(3, 1)]).toEqual([0, 0, 1e30, 2]);
});

it("keeps slides that follow each other together in a short game", () => {
  const line = (id: string) => (id.startsWith("s") ? { ...base, id, type: "slide" as const, prompt: id } : { ...quiz.questions[0]!, id });
  const short = (ids: string[], pin = "123456") => {
    const lobby = e.join(e.createGame({ ...quiz, questions: ids.map(line) }, pin, 0), { id: "x", name: "X", look }, 0);
    return e.advance(e.setLength(lobby, 5), 0).quiz.questions.map((q) => q.id);
  };
  const seven = short(["s1", "s2", "1", "2", "3", "4", "5", "6", "s3", "s4"]);
  expect(seven).toHaveLength(9);
  expect([...seven.slice(0, 2), ...seven.slice(-2)]).toEqual(["s1", "s2", "s3", "s4"]);
  // Only one question is left out, so the slides before it stay or go together.
  for (let pin = 100000; pin < 100030; pin++) {
    const left = short(["1", "2", "3", "4", "s1", "s2", "5", "s3", "6"], String(pin));
    expect([left.includes("s1"), left.includes("s2")], String(pin)).toEqual([left.includes("5"), left.includes("5")]);
    expect(left.includes("s3"), String(pin)).toBe(left.includes("6"));
  }
});

it("gives more time during a question only", () => {
  const asked = e.setAuto(open(start("Ann", "Bo")), true, 10_000);
  expect(e.extend(asked, 0, 11_000).phaseEndsAt).toBe(asked.phaseEndsAt! + 10_000);
  const shown = e.advance(asked, 12_000);
  expect(shown).toMatchObject({ phase: "reveal" });
  expect(shown.phaseEndsAt).not.toBeNull();
  expect(e.extend(shown, 0, 12_500)).toBe(shown);
});

it("mixes fairly: everyone comes everywhere equally often", () => {
  const count = [0, 0, 0];
  // Every outcome of the dice for three things: 3 for the last, 2 for the one before.
  for (const a of [0, 0.4, 0.7]) for (const b of [0, 0.5]) {
    const dice = [a, b];
    count[e.mixed(["x", "y", "z"], () => dice.shift()!).indexOf("x")]!++;
  }
  expect(count).toEqual([2, 2, 2]);
});

it("deals teams in the order people came in", () => {
  const late = start("Ann", "Bo", "Cis");
  const players = Object.fromEntries(Object.values(late.players).reverse().map((p) => [p.id, p]));
  const dealt = e.setTeams({ ...late, players }, 2).players;
  expect(["Ann", "Bo", "Cis"].map((id) => dealt[id]!.team)).toEqual([0, 1, 0]);
});

it("shows pictures on the phone of someone who practises", () => {
  const pictured = { ...quiz, questions: quiz.questions.map((q) => ({ ...q, image: "data:x" })) };
  expect(e.stageOf(e.practise(pictured, "1", 0)).question!.image).toBe("data:x");
});

it("counts another answer as right for typed ones only, and refuses an empty one", () => {
  const estimate = { ...quiz, questions: [{ ...base, id: "1", type: "estimate" as const, prompt: "p", target: 10 }] };
  let g = e.advance(e.join(e.createGame(estimate, "123456", 0), { id: "Ann", name: "Ann", look }, 0), 0);
  g = e.tick(g, g.phaseEndsAt!);
  expect(() => say(g, "Ann", 11_000, [])).toThrow();
  g = e.answer(g, "Ann", { questionId: "1", choices: [], text: "5", bigHoot: false }, 11_000);
  expect(g.phase).toBe("reveal");
  expect(e.accept(g, "1", "5")).toBe(g);
  expect(() => say(open(start("Ann")), "Ann", 11_000, [])).toThrow();
});

it("says who it waits for only when most are in", () => {
  const waiting = (answered: number, all: string[]) =>
    e.stragglers(all.slice(0, answered).reduce((g, id) => say(g, id, 11_000, ["a"]), open(start(...all)))).toSorted();
  expect(waiting(3, ["A", "B", "C", "D", "E"])).toEqual(["D", "E"]);
  expect(waiting(2, ["A", "B", "C", "D"])).toEqual([]);
  expect(waiting(4, ["A", "B", "C", "D", "E", "F", "G"])).toEqual([]);
  expect(waiting(0, ["A", "B"])).toEqual([]);
});

it("leads nobody away in the middle of a game, and tells the remote what comes, also in a short game", () => {
  const g = { ...open(start("Ann")), nextPin: "654321", length: 5 };
  expect(e.stageOf(g).nextPin).toBeUndefined();
  expect(e.stageOf({ ...g, phase: "finished" }).nextPin).toBe("654321");
  expect(e.remoteView(g).upNext).toBe("p");
});
