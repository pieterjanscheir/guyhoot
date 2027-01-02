import { expect, it } from "vitest";
import { parseQuizText } from "./quiz-text";

const only = (text: string) => {
  const { questions, problems, notes } = parseQuizText(text);
  expect([questions.length + problems.length, notes]).toEqual([1, []]);
  return problems[0]?.replace(/^Question 1 \(.*?\): /s, "") ?? questions[0]!;
};
const lines = (mark: string, n: number) => Array.from({ length: n }, (_, i) => `${mark} item ${i}`).join("\n");

it.each([
  ["x".repeat(241) + "\n* a\n- b", "is longer than 240 characters."],
  ["* a\n- b", "starts without a question."],
  ["Q?\n*\n- b", 'has nothing after "*".'],
  ["Q?\n* a\n>", 'has nothing after ">".'],
  [`Q?\n* ${"y".repeat(121)}\n- b`, `"${"y".repeat(30)}…" is longer than 120 characters.`],
  [`Q?\n= ${"y".repeat(81)}`, `"${"y".repeat(30)}…" is longer than 80 characters.`],
  [`Q?\n* a\n- b\n> ${"y".repeat(241)}`, `"${"y".repeat(30)}…" is longer than 240 characters.`],
  [`Q?\n${"z".repeat(50)}`, `cannot read "${"z".repeat(40)}".`],
  ["Q?\ntrue\nfalse", "says true or false twice."],
  ["Q?\ntrue\n> a\n> b", "has two facts."],
  ["Q?\n~ 1\n~ 2", "has two numbers."],
  ["Q?\n~ many", '"many" is not one plain number with a unit, like 102 m.'],
  ["Q?", "has no answers."],
  ["Q?\nis it true", 'cannot read "is it true".'],
  ["Q?\ntrue story", 'cannot read "true story".'],
  ["Q?\na = b", 'cannot read "a = b".'],
  ["Q? # one", "has no answers."],
  ["Q?\n* a\n- b\n= c", "mixes different kinds of answers."],
  ["Q?\ntrue\n?", "mixes different kinds of answers."],
  ["Q?\n" + lines("+", 2), "needs at least three things to put in order."],
  ["Q?\n" + lines("+", 7), "has more than 6 things to put in order."],
  ["Q?\n+ a\n+ b\n+ A", "has two things that are the same."],
  ["Q?\n" + lines("=", 11), "has more than 10 accepted answers."],
  ["Q?\n* a", "needs at least two options."],
  ["Q?\n" + lines("*", 7), "has more than 6 options."],
])("says what is wrong with %j", (text, problem) => expect(only(text)).toBe(problem));

it("accepts everything up to the limit", () => {
  expect(only(`${"x".repeat(240)}\n* ${"a".repeat(120)}\n- b\n> ${"c".repeat(240)}`)).toMatchObject({ type: "choice", double: false, seconds: 20 });
  expect(only(`Q?\n= ${"a".repeat(80)}`)).toMatchObject({ type: "text", accepted: ["a".repeat(80)] });
  expect(only("Q?\n" + lines("=", 10))).toMatchObject({ type: "text" });
  expect(only("Q?\n" + lines("+", 6))).toMatchObject({ type: "order" });
  expect(only("Q?\n" + lines("+", 3))).toMatchObject({ type: "order" });
  expect(only("Q?\n" + lines("*", 6))).toMatchObject({ type: "choice" });
});

it("names the question by its place and first words", () => {
  const { problems } = parseQuizText(`A?\ntrue\n\n${"b".repeat(60)}`);
  expect(problems).toEqual([`Question 2 (${"b".repeat(40)}): has no answers.`]);
});

it("reads seconds and double points, in English and Dutch", () => {
  const extra = (line: string) => {
    const { seconds, double } = parseQuizText(`Q?\n* a\n- b\n! ${line}`).questions[0]!;
    return [seconds, double];
  };
  expect(extra("30 double")).toEqual([30, true]);
  expect(extra("dubbel")).toEqual([20, true]);
  expect(extra("DOUBLE 1")).toEqual([10, true]);
  expect(extra("31")).toEqual([45, false]);
  expect(extra("500 seconds")).toEqual([180, false]);
  expect(extra("doubled")).toEqual([20, false]);
  // Nothing to win in a poll.
  expect(parseQuizText("Q?\n- a\n- b\n! double").questions[0]).toMatchObject({ type: "poll", double: false });
  for (const kind of ["true", "~ 5", "= a", "+ a\n+ b\n+ c"]) expect(parseQuizText(`Q?\n${kind}\n! double`).questions[0]!.double, kind).toBe(true);
});

it("knows true from false in both languages", () => {
  const right = (line: string) => {
    const q = parseQuizText(`Q?\n${line}`).questions[0]!;
    return q.options.find((o) => o.id === q.correct[0])!.text;
  };
  expect(["true", "Waar", "juist"].map(right)).toEqual(["True", "True", "True"]);
  expect(["FALSE", "niet waar", "fout"].map(right)).toEqual(["False", "False", "False"]);
});

it("copes with line ends and spaces from other programs", () => {
  for (const end of ["\r\n", "\r", "\n", "  \n  "]) {
    const { questions, problems } = parseQuizText(["```text", "A?", "* a", "- b", "", "B?", "true", "```"].join(end));
    expect([questions.map((q) => q.prompt), problems]).toEqual([["A?", "B?"], []]);
  }
  // Only a line that starts with it is a code fence.
  expect(parseQuizText("What does ``` do?\ntrue").questions[0]!.prompt).toBe("What does ``` do?");
});

it("removes numbers of a list, and only those", () => {
  const prompts = (...first: string[]) => parseQuizText(first.map((p) => `${p}\ntrue`).join("\n\n")).questions.map((q) => q.prompt);
  expect(prompts("1. A", "2)  B", "3. C")).toEqual(["A", "B", "C"]);
  expect(prompts("7. A", "8. B")).toEqual(["A", "B"]);
  // Counting down is no list.
  expect(prompts("8. A", "7. B")).toEqual(["8. A", "7. B"]);
  expect(prompts("24. December is what?", "B", "C")).toEqual(["24. December is what?", "B", "C"]);
  expect(prompts("In 5. A", "In 6. B")).toEqual(["In 5. A", "In 6. B"]);
});

it("says how it read a doubtful number", () => {
  expect(parseQuizText("How high?\n~ 8.849 m").notes).toEqual(['Question 1 (How high?): "8.849 m" is read as 8849 m.']);
  expect(parseQuizText("How high?\n~ 8849 m").notes).toEqual([]);
});

it("reads slides with one or more signs", () => {
  for (const title of ["# Two", "##  Two"]) expect(only(title)).toMatchObject({ type: "slide", prompt: "Two" });
  // Without a space it is a hashtag.
  expect(only("#Two")).toBe("has no answers.");
});

it("keeps units short, and doubts either mark up to six digits", () => {
  expect(only(`Q?\n~ 5 ${"u".repeat(25)}`)).toMatchObject({ unit: "u".repeat(20) });
  expect(only("Q?\n~ 5 cubic metres")).toMatchObject({ target: 5, unit: "cubic metres" });
  const doubts = (n: string) => parseQuizText(`Q?\n~ ${n}`).notes.length;
  expect(["8.849", "8,849", "384.400", "384 400", "1.384.400"].map(doubts)).toEqual([1, 1, 1, 0, 0]);
});
