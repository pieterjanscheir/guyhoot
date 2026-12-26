import { expect, it } from "vitest";
import * as e from "./engine";
import { changeType, newQuestion, parseQuizFile, reasonable, switchType } from "./quiz";
import { asText, parseQuizText } from "./quiz-text";
import type { Game, Question, Quiz } from "./types";

const quizOf = (text: string): Quiz => ({ id: "q", title: "T", description: "", emoji: "x", updatedAt: 0, questions: parseQuizText(text).questions });
const seat = (quiz: Quiz): Game => e.join(e.createGame(quiz, "123456", 0), { id: "a", name: "Ann", look: { body: 0, eyes: 0, hat: 0 } }, 0);
const steps = (g: Game, n: number): Game => (n ? steps(e.advance(g, 0), n - 1) : g);
const ROUNDS = "# Round one\n> Easy ones\n\nA?\ntrue\n\n# Round two\n\nB?\ntrue\n\n# Bye";

it("a slide is shown at once, without answers, points or standings", () => {
  const g = seat(quizOf(ROUNDS));
  const seen = Array.from({ length: 12 }, (_, i) => steps(g, i + 1)).map((s) => `${s.index} ${s.phase}`);
  expect(seen).toEqual([
    "0 reveal", "1 ready", "1 question", "1 reveal", "1 standings",
    "2 reveal", "3 ready", "3 question", "3 reveal", "3 standings", "4 reveal", "4 finished",
  ]);
  const first = steps(g, 1);
  expect(first.phaseEndsAt).toBeNull();
  expect(e.playerView(first, "a")).toMatchObject({ question: { type: "slide", prompt: "Round one" }, result: null });
  const over = steps(g, 12);
  expect(over.closedAt).toHaveLength(5);
  expect(e.report(over).map((r) => r.question.prompt)).toEqual(["A?", "B?"]);
  expect(e.hardQuestions(over)).toHaveLength(2);
  expect(over.players.a!.streak).toBe(0);
});

it("autopilot leaves time to read it", () => {
  const g = steps(e.setAuto(seat(quizOf(ROUNDS)), true, 0), 1);
  expect(e.tick(g, 9_999)).toBe(g);
  expect(e.tick(g, 10_000)).toMatchObject({ index: 1, phase: "ready" });
  const long = steps(e.setAuto(seat({ ...quizOf(ROUNDS), questions: [{ ...quizOf(ROUNDS).questions[0]!, note: "x".repeat(240) }, ...quizOf(ROUNDS).questions.slice(1)] }), true, 0), 1);
  expect(long.phaseEndsAt! - long.phaseStartedAt).toBeGreaterThan(16_000);
});

it("shuffling leaves it where it is and loses nothing", () => {
  const quiz = quizOf("A?\ntrue\n\nB?\ntrue\n\n# Two\n\nC?\ntrue\n\nD?\ntrue");
  const order = (r: number) => e.shuffle(seat(quiz), () => r).quiz.questions.map((q) => q.prompt);
  for (const r of [0, 0.4, 0.99]) {
    expect(order(r)[2]).toBe("Two");
    expect(order(r).toSorted()).toEqual(["A?", "B?", "C?", "D?", "Two"]);
  }
  expect(order(0)).not.toEqual(order(0.99));
});

it("practising stops at slides too", () => {
  let g = e.practise(quizOf(ROUNDS), "1", 0);
  expect(g).toMatchObject({ index: 0, phase: "reveal" });
  g = e.practiseNext(g, 0);
  expect(g).toMatchObject({ index: 1, phase: "question", phaseEndsAt: null });
});

it("needs a title, and at least one real question beside it", () => {
  const messages = (...questions: Question[]) => e.quizProblems({ ...quizOf(""), questions }).map((p) => p.message);
  expect(messages(newQuestion("slide"))).toEqual(["Add at least one question.", "Question 1: give the slide a title."]);
  expect(messages(...quizOf(ROUNDS).questions)).toEqual([]);
});

it("survives a file and a change of type, and is read from text", () => {
  const quiz = quizOf(ROUNDS);
  expect(quiz.questions[0]).toMatchObject({ type: "slide", prompt: "Round one", note: "Easy ones", options: [] });
  expect(parseQuizFile(JSON.stringify(quiz))[0]!.questions.map((q) => q.type)).toEqual(["slide", "boolean", "slide", "boolean", "slide"]);
  expect(changeType({ ...newQuestion(), prompt: "p", double: true }, "slide")).toMatchObject({ prompt: "p", double: false, options: [], correct: [] });
  // With answers it is a question that happens to start with a hash.
  expect(quizOf("# is called?\n= hash").questions[0]).toMatchObject({ type: "text", prompt: "# is called?" });
});

it("a break shows when it is over, and only autopilot acts on it", () => {
  const quiz = quizOf("# Break\n! 10 min\n\nA?\ntrue\n\n# Two");
  expect(quiz.questions.map((q) => q.minutes)).toEqual([10, undefined, undefined]);
  const at = 5_000;
  const begin = (auto: boolean) => e.advance(e.setAuto(seat(quiz), auto, 0), at);
  expect(begin(false).phaseEndsAt).toBeNull();
  expect(e.breakEnds(quiz.questions[0]!, at)).toBe(605_000);
  expect(quiz.questions.slice(1).map((q) => e.breakEnds(q, at))).toEqual([null, null]);
  expect(e.breakEnds(null, at)).toBeNull();
  expect(e.playerView(begin(false), "a")!.question!.minutes).toBe(10);
  expect(e.remoteView(begin(false)).breakEndsAt).toBe(605_000);
  expect(e.remoteView(e.advance(begin(false), at)).breakEndsAt).toBeUndefined();
  expect(begin(true).phaseEndsAt).toBe(605_000);
  // Switched on half way, or too late.
  expect(e.setAuto(begin(false), true, 300_000).phaseEndsAt).toBe(605_000);
  expect(e.setAuto(begin(false), true, 700_000).phaseEndsAt).toBe(701_000);
});

it("a break survives a file, a text and a look at another type", () => {
  const quiz = quizOf("# Break\n> Drinks\n! 7");
  const q = quiz.questions[0]!;
  expect(q.minutes).toBe(10);
  expect(asText(quiz.questions).text).toBe("# Break\n> Drinks\n! 10 min");
  expect(quizOf("# Break\n! 99").questions[0]!.minutes).toBe(30);
  expect(parseQuizFile(JSON.stringify(quiz))[0]!.questions[0]!.minutes).toBe(10);
  expect(parseQuizFile(JSON.stringify({ ...quiz, questions: [{ ...q, minutes: 4 }] }))[0]!.questions[0]!.minutes).toBeUndefined();
  expect(parseQuizFile(JSON.stringify({ ...quiz, questions: [{ ...q, type: "poll" }] }))[0]!.questions[0]!.minutes).toBeUndefined();
  const away = switchType(q, "cloud");
  expect(away.minutes).toBeUndefined();
  expect(switchType(away, "slide", q).minutes).toBe(10);
  for (const [minutes, fine] of [[0, false], [1, true], [60, true], [61, false], [undefined, true]] as const)
    expect(reasonable({ ...quiz, questions: [{ ...q, minutes }] })).toBe(fine);
});

it("gives a break another minute, also when it is over", () => {
  const begin = (auto: boolean) => e.advance(e.setAuto(seat(quizOf("# Break\n! 2\n\nA?\ntrue\n\n# Two")), auto, 0), 5_000);
  const ends = (g: Game) => e.breakEnds(e.currentQuestion(g), g.phaseStartedAt);
  expect(ends(e.extend(begin(false), 0, 10_000))).toBe(185_000);
  expect(ends(e.extend(begin(false), 0, 300_000))).toBe(360_000);
  expect(e.extend(begin(false), 0, 10_000).phaseEndsAt).toBeNull();
  expect(e.extend(begin(true), 0, 10_000).phaseEndsAt).toBe(185_000);
  const running = begin(true);
  expect(e.extend(running, 1, 10_000)).toBe(running);
  const two = steps(begin(false), 5);
  expect([two.index, two.phase]).toEqual([2, "reveal"]);
  expect(e.extend(two, 2, 10_000)).toBe(two);
});
