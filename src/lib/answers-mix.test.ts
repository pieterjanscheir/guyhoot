import { expect, it } from "vitest";
import { mixAnswers, predictable } from "./answers-mix";
import { newQuestion } from "./quiz";
import type { Question } from "./types";

const ask = (id: string, texts: string[], right = 0): Question => {
  const options = texts.map((text, i) => ({ id: `${id}${i}`, text }));
  return { ...newQuestion("choice"), id, prompt: id, options, correct: [options[right]!.id] };
};
const words = ["owl", "cat", "dog", "fish"];
const quiz = (rights: number[]) => rights.map((right, i) => ask(String(i), words, right));
/** Always the same, so a failure can be repeated. */
const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

it("notices when the right answer is nearly always in the same place", () => {
  expect(predictable(quiz([0, 0, 0, 0]))).toBe(true);
  expect(predictable(quiz([2, 2, 1, 2]))).toBe(true);
  expect(predictable(quiz([0, 0, 0]))).toBe(false);
  expect(predictable(quiz([0, 1, 0, 2]))).toBe(false);
  expect(predictable([])).toBe(false);
  // A poll, true or false, or years in order say nothing.
  expect(predictable([...quiz([0, 0, 0]), { ...ask("x", words), type: "boolean" }, ask("y", ["1914", "1918", "1940"]), ask("z", ["9,5", "3", "1"])])).toBe(false);
});

it("mixes them without changing what is right, and leaves alone what has an order", () => {
  const same = [ask("years", ["1914", "1918", "1940"]), { ...ask("poll", words), type: "poll" as const, correct: [] }];
  const before = [...quiz([0, 0, 0, 0, 0]), ...same, ask("all", ["a", "b", "All of these"], 2), ask("alle", ["a", "Geen van beide", "b"], 0)];
  for (let seed = 1; seed < 200; seed++) {
    const after = mixAnswers(before, dice(seed));
    expect(predictable(after)).toBe(false);
    expect(after.slice(5, 7)).toEqual(same);
    expect(after.slice(7).map((q) => q.options.at(-1)!.text)).toEqual(["All of these", "Geen van beide"]);
    after.forEach((q, i) => {
      expect(q.correct).toEqual(before[i]!.correct);
      expect(q.options.toSorted((a, b) => a.id.localeCompare(b.id))).toEqual(before[i]!.options);
    });
  }
});

it("gives up where every answer has to stay in its place", () => {
  const all = Array.from({ length: 4 }, (_, i) => ask(String(i), ["a", "b", "None of the above"], 2));
  expect(predictable(mixAnswers(all, dice(1)))).toBe(true);
});

it("tries again when chance puts them in one place", () => {
  for (let seed = 1; seed < 300; seed++) expect(predictable(mixAnswers(quiz([0, 0, 0, 0]), dice(seed)))).toBe(false);
});

it("does mix amounts without an order, and counts only questions with one right answer", () => {
  const four = (make: (id: string) => Question) => ["a", "b", "c", "d"].map(make);
  expect(predictable(four((id) => ask(id, ["5", "3", "9"])))).toBe(true);
  expect(predictable(four((id) => ask(id, ["3", "9", "5"])))).toBe(true);
  expect(predictable(four((id) => ask(id, ["5", "5", "5"])))).toBe(true);
  expect(predictable(four((id) => ask(id, ["9", "3", "of them"])))).toBe(true);
  expect(predictable(four((id) => ask(id, ["9", "2,5", "1"])))).toBe(false);
  expect(predictable(four((id) => ask(id, ["1", "2,5", "10"])))).toBe(false);
  expect(predictable(four((id) => ask(id, ["just one"])))).toBe(false);
  expect(predictable(four((id) => ({ ...ask(id, words), correct: [`${id}0`, `${id}1`] })))).toBe(false);
  // "Small" is no "all", and stays where chance puts it.
  const roll = dice(7);
  const places = new Set(Array.from({ length: 50 }, () => mixAnswers([ask("x", ["Small of these", "b", "c"])], roll)[0]!.options.findIndex((o) => o.id === "x0")));
  expect(places.size).toBe(3);
});
