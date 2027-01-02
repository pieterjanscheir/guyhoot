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

it("accepts everything up to the limit, and at most two loose ends", () => {
  const long = sheet(["x".repeat(240), "a".repeat(120), "b", "c", "d", "e", "f", "200", "1 & 6"]);
  expect(long).toMatchObject({ problems: [], notes: [], questions: [{ seconds: 180 }] });
  expect(long.questions[0]!.correct).toHaveLength(2);
  // Ten or more rows: the number in front has two digits.
  expect(sheet(["12", "Q?", "a", "b", "20", "1"]).questions[0]!.prompt).toBe("Q?");
  expect(sheet(["12.", "Q?", "a", "b", "20", "1"]).questions[0]!.prompt).toBe("Q?");
  for (const right of ["1, 2", "1 ,2", "1;2", "1/2", "1 2"]) expect(sheet(["Q?", "a", "b", "20", right]).questions[0]!.correct, right).toHaveLength(2);
  for (const right of ["about 1", "1 or so", "1x2"]) expect(sheet(["Fine", "a", "b", "20", "1"], ["Q?", "a", "b", "20", right]).problems, right).toHaveLength(1);
  for (const seconds of ["about 20", "20 s"]) expect(sheet(["Q?", "a", "b", seconds, "1"]).problems, seconds).toHaveLength(1);
});

it("only skips what is above the first question", () => {
  const { questions, problems } = sheet(["Good", "a", "b", "20", "1"], ["Bad", "a", "b", "20", "x"]);
  expect([questions.length, problems.length]).toEqual([1, 1]);
  expect(sheet(["y".repeat(60), "a", "b", "1", "1"], ["y".repeat(60), "", "b", "20", "1"]).problems[0]).toBe(`Row 2 (${"y".repeat(40)}): needs at least two options.`);
});

it("three cells are not a spreadsheet, four are", () => {
  expect(sheet(["Q?", "a", "b"]).problems[0]).toMatch(/^Question 1/);
  expect(sheet(["Q?", "a", "20", "1"]).problems[0]).toMatch(/^Row 1/);
});

it("tells a column of row numbers from questions, by looking at all rows", () => {
  const sums = sheet(["1", "5 + 7 = ?", "10", "12", "20", "2"], ["2", "Next?", "a", "b", "20", "1"], ["3"], ["4", ""]);
  expect([sums.problems, sums.questions.map((q) => q.prompt)]).toEqual([[], ["5 + 7 = ?", "Next?"]]);
  expect(sums.questions[0]!.options.find((o) => o.id === sums.questions[0]!.correct[0])!.text).toBe("12");
  const { questions, problems } = sheet(["Good?", "a", "b", "20", "1"], ["", "Antwerp", "Ghent", "Bruges", "20", "2"]);
  expect(questions).toHaveLength(1);
  expect(problems).toEqual(["Row 2 (): has no question."]);
});

it("says so when the right answer of the first row is a letter", () => {
  const { questions, problems } = sheet(["Question", "A", "B", "Seconds (5, 10)", "Right"], ["One?", "a", "b", "20", "A"], ["Two?", "a", "b", "20", "2"]);
  expect(questions).toHaveLength(1);
  expect(problems).toEqual([expect.stringMatching(/^Row 2 \(One\?\): needs the number of a right answer/)]);
});

it("says so when no row can be read, or the first question cannot", () => {
  const none = sheet(["Question", "A", "B", "C", "Right"], ["Capital of Belgium", "Brussels", "Ghent", "Antwerp", "Brussels"]);
  expect(none.problems).toEqual(["Row 2 (Capital of Belgium): needs the seconds in the second to last column."]);
  expect(sheet(["Capital", "Brussels", "Ghent", "Antwerp", "Brussels"]).problems).toHaveLength(1);
  const first = sheet(["Is this one?", "a", "b", "c"], ["Two?", "a", "b", "20", "2"]);
  expect(first.questions).toHaveLength(1);
  expect(first.problems).toEqual([expect.stringContaining("Row 1 (Is this one?)")]);
  // A title that asks something, all by itself, is still a title.
  expect(sheet(["Ready?"], ["Two?", "a", "b", "20", "2"]).problems).toEqual([]);
});

it("hands back what it could not read, to repair", () => {
  const { failed } = sheet(["One?", "a", "b", "20", "9"], ["Two?", "a", "b", "20", "2"], ["Three?", "a", "b", "x", "1"]);
  expect(failed).toBe("One?\ta\tb\t20\t9\nThree?\ta\tb\tx\t1");
  expect(parseQuizText(failed).problems).toHaveLength(2);
  expect(parseQuizText("One?\n* a\n\nTwo?\n* a\n- b\n\nThree?").failed).toBe("One?\n* a\n\nThree?");
  expect(parseQuizText("Two?\n* a\n- b").failed).toBe("");
});

it("skips no first row among what was left to repair", () => {
  const rows = "Capital of France\tParis\tLyon\nCapital of Italy\tRome\tPisa\t20\t1";
  const again = parseQuizText(rows, true);
  expect(again.questions).toHaveLength(1);
  expect(again.problems).toEqual([expect.stringContaining("Row 1 (Capital of France)")]);
  expect(again.failed).toBe("Capital of France\tParis\tLyon");
  // Too short to be seen as a row otherwise.
  expect(parseQuizText(again.failed, true).problems).toEqual([expect.stringContaining("Row 1")]);
  expect(parseQuizText("One?\n* a\n- b", true).questions).toHaveLength(1);
});

it("reads what other programs and other hands make of it", () => {
  // Old line ends, more spaces, a quoted last cell, and a time of a number of digits with something behind it.
  const { questions } = parseQuizText('Q  one ?\t a \tb\t20\t1\rQ two?\ta\tb\t20\t"2"');
  expect(questions.map((q) => [q.prompt, q.options.map((o) => o.text), q.options.findIndex((o) => o.id === q.correct[0])])).toEqual([["Q one ?", ["a", "b"], 0], ["Q two?", ["a", "b"], 1]]);
  // One of two numbers points at nothing.
  expect(sheet(["Q?", "a", "b", "20", "1,5"]).problems).toHaveLength(1);
});

it("takes a header for one, whatever numbers are in it", () => {
  const good = ["Two?", "a", "b", "20", "2"];
  for (const time of ["30 seconds", "Seconds"]) expect(sheet(["Question", "A", "B", time, "Right"], good).problems, time).toEqual([]);
  // A time alone is enough to tell a question.
  expect(sheet(["One", "a", "b", "20", "A"], good).problems).toHaveLength(1);
  expect(sheet(["One", "a", "b", "", "1"], good).problems).toHaveLength(1);
  // A second bad row, after the first good one, is no header any more.
  expect(sheet(["Question", "A", "B", "Seconds", "Right"], ["Bad", "a", "", "20", "1"], ["Next", "a", "b", "c", "d"], good).problems).toHaveLength(2);
});
