import * as fc from "fast-check";
import { expect, it } from "vitest";
import { parseQuizText } from "./quiz-text";

const sheet = (...rows: string[][]) => parseQuizText(rows.map((r) => r.join("\t")).join("\r\n"));

it("reads rows from a spreadsheet, below a title and a header", () => {
  const { questions, problems } = sheet(
    ["Quiz template", "", "", "", "", "", "", ""],
    ["", "Question - max 120 characters", "Answer 1", "Answer 2", "Answer 3", "Answer 4", "Time limit (sec) – 5, 10, 20 or 30", "Correct answer(s) - at least one"],
    ["1", "Which bird hoots?", "Owl", "Wren", "", "", "20", "1"],
    ["2", "Which are even?", "1", "2", "3", "4", "25", "2,4", ""],
    ["", "", "", "", "", "", "", ""],
  );
  expect(problems).toEqual([]);
  expect(questions.map((q) => [q.type, q.prompt, q.seconds, q.options.map((o) => o.text), q.correct.map((c) => q.options.find((o) => o.id === c)!.text)])).toEqual([
    ["choice", "Which bird hoots?", 20, ["Owl", "Wren"], ["Owl"]],
    ["choice", "Which are even?", 30, ["1", "2", "3", "4"], ["2", "4"]],
  ]);
});

it("counts answers by column, also after an empty one", () => {
  const { questions } = sheet(["Q?", "a", "", "c", "d", "10", "3"]);
  expect(questions[0]!.options.map((o) => o.text)).toEqual(["a", "c", "d"]);
  expect(questions[0]!.correct).toEqual([questions[0]!.options[1]!.id]);
});

it("reads quotes the way spreadsheets write them", () => {
  const { questions } = sheet(['"Two\nlines, ""quoted"""', '"Owls" fly', "b", "20", "1"], ["3 owls?", "a", "b", "20", "1.2"]);
  expect(questions.map((q) => q.prompt)).toEqual(['Two lines, "quoted"', "3 owls?"]);
  expect(questions[0]!.options[0]!.text).toBe('"Owls" fly');
  expect(questions[1]!.correct).toHaveLength(2);
});

it("says what is wrong with a row", () => {
  const { questions, problems } = sheet(
    ["Good", "a", "b", "20", "1"],
    ["None right", "a", "b", "c", "20", "7"],
    ["Empty one right", "a", "b", "", "20", "3"],
    ["Word", "a", "b", "20", "b"],
    ["No time", "a", "b", "c", "1"],
    ["One", "a", "", "20", "1"],
    ["Seven", "a", "b", "c", "d", "e", "f", "g", "20", "1"],
    ["x".repeat(241), "a", "b", "20", "1"],
    ["Long", "a".repeat(121), "b", "20", "1"],
    ["", "1", "2", "20", "1"],
  );
  expect(questions).toHaveLength(1);
  expect(problems.map((p) => p.replace(/^Row (\d+) .*?\): /, "$1 "))).toEqual([
    "2 needs the number of a right answer in the last column, like 2 or 1,3.",
    "3 needs the number of a right answer in the last column, like 2 or 1,3.",
    "4 needs the number of a right answer in the last column, like 2 or 1,3.",
    "5 needs the seconds in the second to last column.",
    "6 needs at least two options.",
    "7 has more than 6 options.",
    "8 is longer than 240 characters.",
    "9 has an answer longer than 120 characters.",
    "10 has no question.",
  ]);
});

it("never makes a question that cannot be played", () => {
  const cell = fc.oneof(fc.string({ maxLength: 8 }), fc.constantFrom("", "1", "2", "20", "a", '"', "\n"));
  fc.assert(fc.property(fc.array(fc.array(cell, { minLength: 4, maxLength: 9 }), { maxLength: 5 }), (rows) => {
    for (const q of sheet(...rows).questions) {
      if (q.type !== "choice") continue;
      expect(q.correct.length).toBeGreaterThan(0);
      expect(q.options.filter((o) => q.correct.includes(o.id))).toHaveLength(q.correct.length);
      expect(q.options.every((o) => o.text)).toBe(true);
    }
  }));
});
