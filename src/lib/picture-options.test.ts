import { expect, it } from "vitest";
import * as e from "./engine";
import { duplicateQuestion, isBlank, newQuestion, parseQuizFile } from "./quiz";
import { spoken } from "./speech";
import type { Question } from "./types";

const image = "data:image/png;base64,AAAA";
const look = { body: 0, eyes: 0, hat: 0 };
const flags: Question = {
  ...newQuestion(), id: "f", prompt: "Which is the flag of Chile?", correct: ["b", "c"],
  options: [{ id: "a", text: "Cuba", image }, { id: "b", text: " ", image: `${image}b` }, { id: "c", text: "Chile" }],
};
const quiz = { id: "q", title: "Flags", description: "", emoji: "x", updatedAt: 0, questions: [flags] };
const played = () => {
  const open = e.advance(e.advance(e.join(e.createGame(quiz, "123456", 0), { id: "ann", name: "Ann", look }, 0), 0), 0);
  return { open, done: e.answer(open, "ann", { questionId: "f", choices: ["a", "b"], text: "", bigHoot: false }, 0) };
};

it("needs a text or a picture", () => {
  expect(e.quizProblems(quiz)).toEqual([]);
  const without = { ...flags, options: flags.options.map(({ id, text }) => ({ id, text })) };
  expect(e.quizProblems({ ...quiz, questions: [without] }).map((p) => p.message)).toEqual(["Question 1: fill in every option, or remove the empty ones."]);
  expect(isBlank({ ...newQuestion(), options: [{ id: "a", text: "", image }] })).toBe(false);
});

it("calls a picture without a text by its place", () => {
  const { open, done } = played();
  expect(e.correctLabels(flags)).toEqual(["🖼️ 2", "Chile"]);
  expect(e.inWords(flags, { choices: ["a", "b"], text: "", correct: false })).toBe("Cuba / 🖼️ 2");
  expect(spoken(open, "nl")).toEqual(["Cuba", "Foto 2", "Chile"]);
  expect(spoken(done, "en")).toEqual(["Right answer: Picture 2, Chile"]);
});

it("needs a text next to pictures to put in order, as their place is the answer", () => {
  const order = (text: string): Question => ({ ...flags, type: "order", correct: [], options: ["a", "b", "c"].map((id) => ({ id, text: text && text + id, image: image + id })) });
  expect(e.quizProblems({ ...quiz, questions: [order("")] })[0]!.message).toBe("Question 1: fill in every option, or remove the empty ones.");
  expect(e.quizProblems({ ...quiz, questions: [order("x")] })).toEqual([]);
});

it("shows phones the pictures, and only afterwards which one was right", () => {
  const { open, done } = played();
  const before = e.playerView(open, "ann")!;
  expect(before.question!.options.map((o) => o.image)).toEqual([image, `${image}b`, undefined]);
  expect(before.result).toBeNull();
  expect(e.playerView(done, "ann")!.result!.pictures).toEqual([`${image}b`]);
});

it("survives copying, and a file without strange addresses", () => {
  expect(duplicateQuestion(flags).options.map((o) => o.image)).toEqual([image, `${image}b`, undefined]);
  const strange = { ...quiz, questions: [{ ...flags, options: [...flags.options, { id: "d", text: "D", image: "https://evil.example/x.png" }] }] };
  expect(parseQuizFile(JSON.stringify(strange))[0]!.questions[0]!.options.map((o) => o.image)).toEqual([image, `${image}b`, undefined, undefined]);
});
