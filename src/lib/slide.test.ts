import { expect, it } from "vitest";
import * as e from "./engine";
import { changeType, newQuestion, parseQuizFile } from "./quiz";
import { parseQuizText } from "./quiz-text";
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
