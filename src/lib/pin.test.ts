import { expect, it } from "vitest";
import * as e from "./engine";
import { changeType, isBlank, newQuestion, parseQuizFile } from "./quiz";
import { hits, place, placeText, readPlace } from "./spot";
import type { Question, Quiz } from "./types";

const PICTURE = "data:image/png;base64,AAAA";
const question: Question = { ...newQuestion("pin"), id: "p", prompt: "Where?", image: PICTURE, spot: { x: 50, y: 50, r: 10, ratio: 0.5 } };
const quiz: Quiz = { id: "q", title: "T", description: "", emoji: "x", updatedAt: 0, questions: [question] };
const LOOK = { body: 0, eyes: 0, hat: 0 };
const open = () => ["a", "b"].reduce((g, id) => e.join(g, { id, name: id, look: LOOK }, 0), e.createGame(quiz, "123456", 0));
const asked = () => e.advance(e.advance(open(), 0), 0);
const tap = (g: ReturnType<typeof open>, id: string, text: string) => e.answer(g, id, { questionId: "p", choices: [], text, bigHoot: false }, 0);

it("measures a circle on a picture that is not square", () => {
  const spot = question.spot!;
  expect(hits(spot, place(60, 50))).toBe(true);
  expect(hits(spot, place(60.1, 50))).toBe(false);
  // Half as high as wide, so 20% of the height is as far as 10% of the width.
  expect(hits(spot, place(50, 70))).toBe(true);
  expect(hits(spot, place(50, 70.1))).toBe(false);
  expect(hits(spot, place(42, 62))).toBe(true);
  expect(hits(spot, place(41, 64))).toBe(false);
});

it("reads places back, and nothing else", () => {
  expect(readPlace(placeText(place(12.345, 80)))).toEqual({ x: 12.3, y: 80 });
  expect(place(-5, 140)).toEqual({ x: 0, y: 100 });
  expect(readPlace("999 0")).toEqual({ x: 100, y: 0 });
  for (const bad of ["", "5", "5,5", "1 2 3", "-1 5", "x 5", "1e1 5"]) expect(readPlace(bad), bad).toBeNull();
});

it("scores a tap inside the circle, and shows phones nothing early", () => {
  let g = asked();
  const before = e.playerView(g, "a")!;
  expect(before.question).toMatchObject({ type: "pin", image: PICTURE });
  expect(JSON.stringify(before)).not.toContain("spot");
  expect(e.playerView(e.advance(open(), 0), "a")!.question!.image).toBeUndefined();
  expect(() => tap(g, "a", "left")).toThrow("Tap the picture first.");
  g = tap(tap(g, "a", "55 50"), "b", "80 50.04");
  expect(g.phase).toBe("reveal");
  expect(g.answers.p).toMatchObject({ a: { correct: true, points: 150, text: "55 50" }, b: { correct: false, points: 0, text: "80 50" } });
  expect(e.playerView(g, "a")!.question!.image).toBeUndefined();
  expect(e.playerView(g, "a")!.result).toMatchObject({ correct: true, answers: [] });
});

it("needs a picture and a spot", () => {
  const problems = (q: Partial<Question>) => e.quizProblems({ ...quiz, questions: [{ ...question, ...q }] }).map((p) => p.message);
  expect(problems({})).toEqual([]);
  expect(problems({ image: undefined })).toEqual(["Question 1: add a picture."]);
  expect(problems({ spot: undefined })).toEqual(["Question 1: tap the right spot on the picture."]);
});

it("survives a file, and leaves nothing behind in another type", () => {
  const load = (spot: unknown) => parseQuizFile(JSON.stringify({ title: "T", questions: [{ ...question, spot }] }))[0]!.questions[0]!;
  expect(load(question.spot).spot).toEqual(question.spot);
  expect(load({ x: -3, y: 200, r: 1, ratio: 2 }).spot).toEqual({ x: 0, y: 100, r: 4, ratio: 2 });
  expect(load({ x: 5, y: 5, r: 90, ratio: 2 }).spot!.r).toBe(40);
  for (const bad of [null, "x", {}, { x: 1, y: 1, r: 1 }, { x: 1, y: 1, r: 1, ratio: 0 }, { x: "1", y: 1, r: 1, ratio: 1 }]) expect(load(bad).spot).toBeUndefined();
  expect(changeType(question, "choice")).toMatchObject({ image: PICTURE });
  expect(changeType(question, "choice").spot).toBeUndefined();
  expect(changeType({ ...newQuestion(), slow: true }, "pin").slow).toBeUndefined();
  expect(isBlank({ ...newQuestion("pin"), spot: question.spot })).toBe(false);
});
