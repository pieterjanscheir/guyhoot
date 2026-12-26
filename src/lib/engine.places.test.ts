import { expect, it } from "vitest";
import * as e from "./engine";
import type { Game, Question, Quiz } from "./types";

const look = { body: 0, eyes: 0, hat: 0 };
const things = ["a", "b", "c", "d"].map((id) => ({ id, text: id.toUpperCase() }));
const base = { double: false, accepted: [], correct: [], options: [], seconds: 10, prompt: "p" };
const quizOf = (...questions: Question[]): Quiz => ({ id: "q", title: "T", description: "", emoji: "", updatedAt: 0, questions });
const order: Question = { ...base, id: "1", type: "order", options: things };
const words: Question = { ...base, id: "2", type: "cloud" };
const seat = (quiz: Quiz, names: string[]) => names.reduce((g, name, i) => e.join(g, { id: name, name, look }, i), e.createGame(quiz, "123456", 0));
const open = (g: Game) => e.tick(e.advance(g, 6000), 10000);
const say = (g: Game, id: string, input: { choices?: string[]; text?: string }, now = 10000) =>
  e.answer(g, id, { questionId: g.quiz.questions[g.index]!.id, choices: [], text: "", bigHoot: false, ...input }, now);

it("pays for each thing in the right place, and not for the others", () => {
  let g = open(seat(quizOf(order), ["one", "two", "none"]));
  g = say(g, "one", { choices: ["a", "c", "d", "b"] });
  g = say(g, "two", { choices: ["a", "b", "d", "c"] });
  g = say(g, "none", { choices: ["b", "a", "d", "c"] });
  expect(["one", "two", "none"].map((id) => g.players[id]!.score)).toEqual([25, 50, 0]);
});

it("does not open a question before its time", () => {
  const ready = e.advance(seat(quizOf(order), ["Ann"]), 6000);
  expect(e.tick(ready, ready.phaseEndsAt! - 1).phase).toBe("ready");
  expect(e.tick(ready, ready.phaseEndsAt!).phase).toBe("question");
});

it("deals the teams in the order people came in, whatever order the server gives them", () => {
  const g = seat(quizOf(order), ["Ann", "Bo", "Cas"]);
  const mixed = { ...g, players: { Bo: g.players.Bo!, Ann: g.players.Ann!, Cas: g.players.Cas! } };
  const teams = e.setTeams(mixed, 2).players;
  expect([teams.Ann!.team, teams.Bo!.team, teams.Cas!.team]).toEqual([0, 1, 0]);
});

it("plays every question when the part asked for is as long as the quiz", () => {
  const eleven = Array.from({ length: 11 }, (_, i): Question => ({ ...order, id: String(i) }));
  const length = e.setLength(seat(quizOf(...eleven), ["Ann"]), 10);
  expect(e.advance(length, 1).quiz.questions).toHaveLength(10);
  const ten = e.setLength(seat(quizOf(...eleven.slice(0, 10)), ["Ann"]), 10);
  expect(e.advance(ten, 1).quiz.questions.map((q) => q.id)).toEqual(eleven.slice(0, 10).map((q) => q.id));
});

it("calls two in a row a roll, and one not", () => {
  const g = seat(quizOf(order), ["Ann"]);
  const roll = (bestStreak: number) => e.awards({ ...g, players: { Ann: { ...g.players.Ann!, bestStreak } } }).some((a) => a.title === "On a roll");
  expect([roll(1), roll(2)]).toEqual([false, true]);
});

it("shows the remote twelve words of a cloud at most, and only after a cloud", () => {
  const names = Array.from({ length: 14 }, (_, i) => `p${i}`);
  let g = open(seat(quizOf(words, order), names));
  names.forEach((name, i) => { g = say(g, name, { text: `word${String.fromCharCode(97 + i)}` }); });
  expect(g.phase).toBe("reveal");
  expect(e.remoteView(g).words).toHaveLength(12);
  while (g.phase !== "question") g = e.advance(g, 40000);
  expect(g.phase).toBe("question");
  g = names.reduce((now, name) => say(now, name, { choices: ["a", "b", "c", "d"] }, 40000), g);
  expect([g.phase, e.remoteView(g).words]).toEqual(["reveal", []]);
});

it("takes an answer until the very last moment it allows for", () => {
  const g = open(seat(quizOf(order), ["Ann", "Bo"]));
  const last = g.phaseEndsAt! + e.GRACE_MS;
  expect(say(g, "Ann", { choices: ["a", "b", "c", "d"] }, last).players.Ann!.score).toBeGreaterThanOrEqual(0);
  expect(() => say(g, "Ann", { choices: ["a", "b", "c", "d"] }, last + 1)).toThrow();
});

it("lists people with the same total by name", () => {
  const g = seat(quizOf(order), ["Zoe", "Ann", "Bo"]);
  const over = { ...g, index: 0, phase: "finished" as const, players: Object.fromEntries(Object.entries(g.players).map(([id, p]) => [id, { ...p, score: 100 }])) };
  const round = { ...over, players: Object.values(over.players) };
  const total = e.evening(over, [round, { ...round, pin: "654321" }]);
  expect(total.standings.map((r) => r.name)).toEqual(["Ann", "Bo", "Zoe"]);
});

it("sees no difference that only a computer makes, also far from zero", () => {
  expect(1024.3 - 1024).not.toBe(0.3);
  expect(e.distance(1024.3, 1024)).toBe(0.3);
});

it("says about how long a quiz takes", () => {
  // 4 to get ready, two thirds of 30, 8 for the answer and 6 for the standings: 38 seconds.
  const asked = (n: number) => Array.from({ length: n }, (_, i): Question => ({ ...order, id: String(i), seconds: 30 }));
  const pause: Question = { ...base, id: "s", type: "slide", minutes: 10 };
  expect(e.minutesFor([])).toBe(1);
  expect(e.minutesFor(asked(10))).toBe(6);
  expect(e.minutesFor(asked(10), { roomy: true })).toBe(10);
  expect(e.minutesFor(asked(20))).toBe(15);
  expect(e.minutesFor(asked(20), { length: 5 })).toBe(3);
  expect(e.minutesFor(asked(5), { length: 10 })).toBe(3);
  expect(e.minutesFor([...asked(20), pause], { length: 5 })).toBe(15);
});

it("gives a long question before a sound the time to be read out", () => {
  const long = "x".repeat(100);
  expect(e.readyFor({ prompt: long })).toBe(e.READY_MS);
  expect(e.readyFor({ prompt: "Who sings?", clip: "c" })).toBe(e.READY_MS);
  expect(e.readyFor({ prompt: long, clip: "c" })).toBe(8000);
  expect(e.readyFor({ prompt: long.repeat(2), clip: "c" })).toBe(12_000);
});

/** Every name with its points for each question, as if they were played. */
function played(questions: Question[], points: Record<string, number[]>, texts: Record<string, string[]> = {}): Game {
  const names = Object.keys(points);
  const g = seat(quizOf(...questions), names);
  const answers = Object.fromEntries(questions.map((q, i) => [q.id, Object.fromEntries(names.map((n) => [n, { choices: [], text: texts[n]?.[i] ?? "", bigHoot: false, ms: 1, correct: false, points: points[n]![i]! }]))]));
  const players = Object.fromEntries(names.map((n) => [n, { ...g.players[n]!, score: points[n]!.reduce((a, b) => Math.max(0, a + b), 0) }]));
  return { ...g, phase: "finished", index: questions.length - 1, players, answers };
}
const prize = (g: Game, title: string) => e.awards(g).filter((a) => a.title === title).map((a) => [a.player.name, a.detail]);

it("has a prize for who came from far behind", () => {
  const five = Array.from({ length: 5 }, (_, i): Question => ({ ...order, id: `q${i}` }));
  const points = { Ann: [100, 100, 100, 0, 0], Bo: [90, 90, 90, 0, 0], Cas: [80, 80, 80, 0, 0], Dee: [-50, 0, 10, 100, 150] };
  const g = played(five, points);
  expect(prize(g, "Biggest comeback")).toEqual([]);
  const far = played(five, { ...points, Dee: [-50, 0, 10, 150, 150] });
  expect(prize(far, "Biggest comeback")).toEqual([["Dee", "from place 4 to place 1"]]);
  expect(prize({ ...far, together: true }, "Biggest comeback")).toEqual([]);
  expect(prize({ ...far, teams: 2 }, "Biggest comeback")).toEqual([]);
  // The places after one or two questions say little, and one that does not count says nothing.
  expect(prize(played(five.slice(0, 3), { ...points, Dee: [0, 0, 400] }), "Biggest comeback")).toEqual([]);
  const off = { ...far, quiz: quizOf(...five.map((q, i) => (i === 2 ? { ...q, off: true } : q))) };
  expect(prize(off, "Biggest comeback")).toEqual([["Dee", "from place 4 to place 1"]]);
});

it("has a prize for the best guess, for its size", () => {
  const guess = (id: string, target: number): Question => ({ ...base, id, type: "estimate", target });
  const none = { Ann: [0, 0], Bo: [0, 0] };
  expect(prize(played([guess("a", 100), guess("b", 20000)], none, { Ann: ["97", "9"], Bo: ["9", "20200"] }), "Closest guess")).toEqual([["Bo", "20\u202f200, and it was 20\u202f000"]]);
  expect(prize(played([guess("a", 100), guess("b", 2)], none, { Ann: ["89", "9"], Bo: ["112", "3"] }), "Closest guess")).toEqual([]);
  expect(prize(played([{ ...guess("a", 100), among: ["Ann", "Bo"] }, guess("b", 2)], none, { Ann: ["100", "9"], Bo: ["1", "30"] }), "Closest guess")).toEqual([]);
});

it("gives those prizes to the best, not to who ranks first or has left", () => {
  const four = Array.from({ length: 4 }, (_, i): Question => ({ ...order, id: `q${i}` }));
  // Ann rises from 4 to 1, Eva from 6 to 2.
  const g = played(four, { Ann: [0, 0, 60, 900], Bo: [100, 0, 0, 0], Cas: [90, 0, 0, 0], Dee: [80, 0, 0, 0], Fay: [50, 0, 0, 0], Eva: [0, 0, 0, 800] });
  expect(prize(g, "Biggest comeback")).toEqual([["Eva", "from place 6 to place 2"]]);
  const guess: Question = { ...base, id: "a", type: "estimate", target: 100 };
  const edge = played([guess], { Ann: [0], Bo: [0] }, { Ann: ["150"], Bo: ["110"] });
  expect(prize(edge, "Closest guess")).toEqual([["Bo", "110, and it was 100"]]);
  const { Bo: _, ...left } = edge.players;
  expect(prize({ ...edge, players: left }, "Closest guess")).toEqual([]);
});

it("gives phones a moment to send what they have when the host closes early", () => {
  const opened = (q: Question) => e.advance(e.advance(seat(quizOf(q), ["Ann", "Bo"]), 0), 1000);
  const typed: Question = { ...base, id: "t", type: "text", accepted: ["owl"] };
  const g = opened(typed);
  expect(g.phase).toBe("question");
  const closing = e.moveOn(g, 5000);
  expect([closing.phase, closing.phaseEndsAt]).toEqual(["question", 6000]);
  // A second click changes nothing; the clock closes it.
  expect(e.moveOn(closing, 5500)).toBe(closing);
  const late = e.submitAnswer(closing, "Ann", { questionId: typed.id, choices: [], text: "owl", bigHoot: false }, 5900);
  expect(e.tick(late, 6399).phase).toBe("question");
  expect(e.tick(late, 6400)).toMatchObject({ phase: "reveal", answers: { [typed.id]: { Ann: { correct: true } } } });
  // Where nothing times it any more, a click still does.
  expect(e.moveOn(closing, 6400).phase).toBe("reveal");
  expect(e.moveOn({ ...g, phaseEndsAt: 5999 }, 5000).phaseEndsAt).toBe(5999);
  expect(e.moveOn({ ...g, phaseEndsAt: null }, 5000).phase).toBe("reveal");
  expect(e.moveOn(opened(order), 5000).phase).toBe("question");
  const choice: Question = { ...base, id: "c", type: "choice", options: [{ id: "a", text: "A" }, { id: "b", text: "B" }], correct: ["a"] };
  expect(e.moveOn(opened(choice), 5000).phase).toBe("reveal");
  expect(e.moveOn(opened({ ...choice, correct: ["a", "b"] }), 5000).phase).toBe("question");
  expect(e.moveOn(closing.phase === "question" ? e.advance(closing, 5000) : g, 5000).phase).toBe("finished");
});
