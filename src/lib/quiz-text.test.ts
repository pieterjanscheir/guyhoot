import { expect, test } from "vitest";
import * as fc from "fast-check";
import { normalise, quizProblems } from "./engine";
import { newQuestion, newQuiz, TIME_CHOICES } from "./quiz";
import { AI_INSTRUCTIONS, asText, EXAMPLE, EXAMPLE_NL, parseQuizText } from "./quiz-text";
import { readyMadeFor } from "./ready-made";
import type { Question } from "./types";

const one = (text: string) => parseQuizText(text).questions[0]!;

test("the Dutch example says the same", () => {
  const [en, nl] = [EXAMPLE, EXAMPLE_NL].map((text) => parseQuizText(text));
  expect(nl!.problems).toEqual([]);
  expect(nl!.questions.map((q) => [q.type, q.options.length, q.correct.length, q.target])).toEqual(en!.questions.map((q) => [q.type, q.options.length, q.correct.length, q.target]));
  expect(AI_INSTRUCTIONS).toContain("[LANGUAGE]");
});

test("the example shows every kind and is ready to host", () => {
  const { questions, problems } = parseQuizText(EXAMPLE);
  expect(problems).toEqual([]);
  expect(questions.map((q) => q.type)).toEqual(["choice", "boolean", "text", "estimate", "poll", "order", "cloud"]);
  expect(quizProblems({ ...newQuiz(), title: "Test", questions })).toEqual([]);
  const [choice, bool, text, estimate] = questions;
  expect(choice!.options.filter((o) => choice!.correct.includes(o.id)).map((o) => o.text)).toEqual(["Brussels"]);
  expect(choice!.note).toBe("It has 19 municipalities.");
  expect(bool!.correct).toEqual([bool!.options[1]!.id]);
  expect(text!.accepted).toEqual(["bat", "a bat"]);
  expect(estimate).toMatchObject({ target: 102, unit: "m" });
});

test("reads what assistants and Windows tend to produce", () => {
  const { questions, problems } = parseQuizText("```text\r\n1. One?\r\n* a\r\n- b\r\n\r\n  \r\n2) Two?\r\nTRUE\r\n```\r\n");
  expect(problems).toEqual([]);
  expect(questions.map((q) => q.prompt)).toEqual(["One?", "Two?"]);
  expect(one("1969. Which year was better?\n* a\n- b").prompt).toBe("1969. Which year was better?");
});

test("reads numbers in Belgian and English notation", () => {
  const target = (n: string) => one(`How much?\n~ ${n}`).target;
  expect(target("12 500,5 km")).toBe(12500.5);
  expect(target("12,500.5 km")).toBe(12500.5);
  expect(target("12.500,5 km")).toBe(12500.5);
  expect(target("384.400 km")).toBe(384400);
  expect(target("1.000.000")).toBe(1000000);
  expect(target("3,14")).toBe(3.14);
  expect(target("0.125")).toBe(0.125);
  expect(target("-40 °C")).toBe(-40);
});

test("reads a list where only some questions are numbered", () => {
  const { questions } = parseQuizText("1. A?\ntrue\n\n2. B?\ntrue\n\n3. C?\ntrue\n\nD?\ntrue\n\nE?\ntrue");
  expect(questions.map((q) => q.prompt)).toEqual(["A?", "B?", "C?", "D?", "E?"]);
});

test("only strips numbers that count up", () => {
  const prompts = parseQuizText("1. One?\ntrue\n\n24. December is a holiday.\ntrue\n\n2. Two?\ntrue").questions.map((q) => q.prompt);
  expect(prompts).toEqual(["One?", "24. December is a holiday.", "Two?"]);
  const dates = parseQuizText("24. December?\ntrue\n\nA?\ntrue\n\nB?\ntrue\n\n25. December?\ntrue").questions.map((q) => q.prompt);
  expect(dates).toEqual(["24. December?", "A?", "B?", "25. December?"]);
  const later = parseQuizText("11. Eleven?\ntrue\n\n12. Twelve?\ntrue\n\n1. New round?\ntrue").questions.map((q) => q.prompt);
  expect(later).toEqual(["Eleven?", "Twelve?", "New round?"]);
});

test("refuses what is not one number, and says how doubtful ones are read", () => {
  for (const bad of ["10-20 km", "1969-07-20", "1e6", "1E6", "12 5 km", "5'11", "1.2.3", "about 5", "3 to 5 km"])
    expect(parseQuizText(`Q?\n~ ${bad}`).problems, bad).toHaveLength(1);
  expect(parseQuizText("Q?\n~ 8.849 km").notes).toEqual(['Question 1 (Q?): "8.849 km" is read as 8849 km.']);
  expect(parseQuizText("Q?\n~ 12.5 km\n\nR?\n~ 1.000.000\n\nS?\n~ 384400 km").notes).toEqual([]);
});

test("never drops or shortens anything silently", () => {
  expect(parseQuizText("Q?\ntrue\nfalse").problems).toHaveLength(1);
  expect(parseQuizText("Q?\n~ 1\n~ 2").problems).toHaveLength(1);
  expect(parseQuizText(`Q?\n* ${"x".repeat(121)}\n- b`).problems).toHaveLength(1);
  const fenced = parseQuizText("Here is your quiz:\n```\nOne?\ntrue\n```");
  expect(fenced.questions.map((q) => q.prompt)).toEqual(["One?"]);
});

test("time and double points", () => {
  expect(one("Q?\n* a\n- b\n! 30 double")).toMatchObject({ seconds: 30, double: true });
  expect(one("Q?\n- a\n- b\n! 25 double")).toMatchObject({ type: "poll", seconds: 30, double: false });
  expect(one("Q?\ntrue\n! 500").seconds).toBe(180);
});

test("names what it cannot read and keeps the rest", () => {
  const { questions, problems } = parseQuizText("Lonely?\n\nMixed?\n* a\n= b\n\nFine?\ntrue\n\nOdd?\nwhat\n\n- no question\n- at all");
  expect(questions).toHaveLength(1);
  expect(problems).toHaveLength(3);
  expect(problems[0]).toBe("Question 1 (Lonely?): has no answers.");
});

test("things to put in order, and word clouds", () => {
  const { questions, problems } = parseQuizText("Oldest first\n+ One\n+ Two\n+ Three\n! 45 double\n\nIn a word?\n?\n\nToo few\n+ One\n+ Two\n\nTwins\n+ One\n+ one\n+ Two\n\nBoth\n+ One\n= Two");
  expect(questions.map((q) => q.type)).toEqual(["order", "cloud"]);
  expect(questions[0]).toMatchObject({ seconds: 45, double: true });
  expect(questions[0]!.options.map((o) => o.text)).toEqual(["One", "Two", "Three"]);
  expect(problems).toHaveLength(3);
});

/** What a question asks, without the ids. */
const gist = ({ id: _, options, correct, image: _i, clip: _c, slow: _s, ...q }: Question) => ({ ...q, note: q.note || undefined, options: options.map((o) => [o.text, correct.includes(o.id)]) });

test("every ready-made quiz survives being text for a while", () => {
  for (const quiz of [...readyMadeFor("nl"), ...readyMadeFor("en")]) {
    const { text, left } = asText(quiz.questions);
    const back = parseQuizText(text);
    expect([left, back.problems, back.notes], quiz.title).toEqual([0, [], []]);
    expect(back.questions.map(gist), quiz.title).toEqual(quiz.questions.map(gist));
  }
});

test("so does what people type themselves", () => {
  const words = fc.stringMatching(/^[a-zé0-9*?#!+=~>.-][a-z ,?!'.-]{0,30}[a-z?]$/);
  const tidy = (text: string) => text.replace(/\s+/g, " ").trim();
  fc.assert(fc.property(
    words, fc.uniqueArray(words, { minLength: 3, maxLength: 6, selector: (w) => normalise(w) || w }), words, fc.constantFrom(...TIME_CHOICES), fc.integer({ min: -99999, max: 99999 }),
    (prompt, texts, note, seconds, n) => {
      const options = texts.map((text, i) => ({ id: `${i}`, text: tidy(text) }));
      const shared = { prompt: `Is it ${tidy(prompt)}`, note: tidy(note), seconds };
      const questions: Question[] = [
        { ...newQuestion("choice"), ...shared, options, correct: ["1", "2"], double: true },
        { ...newQuestion("poll"), ...shared, options },
        { ...newQuestion("order"), ...shared, options },
        { ...newQuestion("estimate"), ...shared, target: n / 100, unit: "km" },
        { ...newQuestion("cloud"), ...shared },
        { ...newQuestion("text"), ...shared, accepted: options.map((o) => o.text) },
      ];
      const back = parseQuizText(asText(questions).text);
      expect(back.problems).toEqual([]);
      expect(back.questions.map(gist)).toEqual(questions.map(gist));
    },
  ));
});

test("a question that is nothing without its picture stays behind", () => {
  const options = [{ id: "a", text: "", image: "x" }, { id: "b", text: "Yes" }];
  const { text, left } = asText([
    { ...newQuestion("pin"), prompt: "Where?" },
    { ...newQuestion("choice"), prompt: "Which?", options, correct: ["b"] },
    { ...newQuestion("choice"), prompt: "" },
    { ...newQuestion("slide"), prompt: "" },
    { ...newQuestion("cloud"), prompt: "- One\n word" },
  ]);
  expect({ text, left }).toEqual({ text: "One word\n?", left: 4 });
});

test("slides and units are written as they are read", () => {
  const { text, left } = asText([
    { ...newQuestion("slide"), prompt: " Round  two ", note: "Get a\n drink" },
    { ...newQuestion("estimate"), prompt: "- *  How many?", target: 7, seconds: 30 },
    { ...newQuestion("slide"), prompt: "Bye" },
  ]);
  expect(asText([
    { ...newQuestion("text"), prompt: "Capital?", accepted: ["Paris", " "] },
    { ...newQuestion("estimate"), prompt: "A mile?", target: 1.609, unit: "km" },
    { ...newQuestion("boolean"), prompt: "Agree?", options: [{ id: "t", text: "Agreed" }, { id: "f", text: "No way" }], correct: ["f"] },
  ]).text).toBe("Capital?\n= Paris\n\nA mile?\n~ 1.6090 km\n\nAgree?\n- Agreed\n* No way");
  expect(parseQuizText("A mile?\n~ 1.6090 km", false, "nl")).toMatchObject({ notes: [], questions: [{ target: 1.609 }] });
  expect(parseQuizText("A mile?\n~ 1,609 km", false, "nl")).toMatchObject({ notes: [], questions: [{ target: 1.609 }] });
  expect({ text, left }).toEqual({ text: "# Round two\n> Get a drink\n\nHow many?\n~ 7\n! 30\n\n# Bye", left: 0 });
});

test("a dash that Word made longer is still a wrong answer", () => {
  expect(one("Q?\n* a\n– b\n—c").options.map((o) => o.text)).toEqual(["a", "b", "c"]);
});

const read = (text: string) => {
  const { questions, problems } = parseQuizText(text);
  expect(problems).toEqual([]);
  return questions.map((q) => [q.prompt, ...q.options.map((o) => (q.correct.includes(o.id) ? "*" : "-") + o.text), ...q.accepted]);
};

test("reads the markdown an assistant writes", () => {
  expect(read(`Zeker! Hier is je quiz:

## **Ronde 2**

---

**1. Wat is de hoofdstad?**
* **Brussel**
- Gent

**Vraag 2: Wie is dit?**

- [x] Magritte
- [ ] Ensor

### Vraag 3
Hoe heet de \\*rivier\\*?
= Schelde

Veel plezier!`)).toEqual([["Ronde 2"], ["Wat is de hoofdstad?", "*Brussel", "-Gent"], ["Wie is dit?", "*Magritte", "-Ensor"], ["Hoe heet de *rivier*?", "Schelde"]]);
});

test("reads options with letters, and the answer below them", () => {
  const right = ["Capital?", "-Ghent", "*Brussels", "-Bruges"];
  const options = "Capital?\nA) Ghent\nB) Brussels\nC) Bruges\n";
  for (const answer of ["Answer: B", "**Correct answer:** B) Brussels", "Antwoord: brussels", "Juiste antwoord: B.", "\nHet juiste antwoord: (B)"])
    expect(read(options + answer), answer).toEqual([right]);
  expect(read("Capital?\nA. Ghent\nB. Brussels ✅\nC. Bruges")).toEqual([right]);
  expect(read("Capital?\n- Ghent\n- Brussels (correct)\n- Bruges")).toEqual([right]);
  expect(read("Capital?\n* Ghent\n* Brussels\n* Bruges\nAnswer: Brussels")).toEqual([right]);
  expect(read("Both?\nA) One\nB) Two\nC) Three\nAnswer: A and C\n> Yes")).toEqual([["Both?", "*One", "-Two", "*Three"]]);
  expect(read("Capital?\nAnswer: Brussels")).toEqual([["Capital?", "Brussels"]]);
  expect(one("Is it?\nAnswer: true").type).toBe("boolean");
  // Not sure is not right.
  for (const doubt of [`${options}Answer: Namur`, options.trim()]) expect(parseQuizText(doubt).problems, doubt).toHaveLength(1);
});

test("puts a question over two lines together, and leaves our own format alone", () => {
  expect(read("Look at this map.\nWhich country is it?\n* Peru\n- Chile")).toEqual([["Look at this map. Which country is it?", "*Peru", "-Chile"]]);
  expect(parseQuizText("Which country?\nPeru\n- Chile\n- Cuba").problems).toHaveLength(1);
  // A lonely question without answers is still one to repair.
  expect(parseQuizText("Who?\n\nWhere?\n* Here\n- There").problems).toHaveLength(1);
  expect(read("Which plan?\n* Plan A\n- A) or B)\n\n2 * 3 * 4 = ?\n= 24\n\nHier is het?\ntrue")).toEqual([["Which plan?", "*Plan A", "-A) or B)"], ["2 * 3 * 4 = ?", "24"], ["Hier is het?", "*True", "-False"]]);
});

test("a note for whoever hosts", () => {
  const text = "Q?\n* a\n- b\n> Fact\n% Ask Opa\n\n# Round\n% Fill the glasses";
  const { questions, problems } = parseQuizText(text);
  expect(problems).toEqual([]);
  expect(questions.map((q) => [q.note, q.cue])).toEqual([["Fact", "Ask Opa"], [undefined, "Fill the glasses"]]);
  expect(asText(questions)).toEqual({ text, left: 0 });
  expect(parseQuizText("Q?\ntrue\n% a\n% b").problems).toEqual(["Question 1 (Q?): has two notes for the host."]);
  expect(parseQuizText("Q?\ntrue\n%5").problems).toHaveLength(1);
});

test("a poll stays a poll, with ticks in its options", () => {
  const options = ["Yes ✅", "No ❌"].map((text, i) => ({ id: String(i), text }));
  const poll = { ...newQuestion("poll"), prompt: "Q?", options };
  const { text } = asText([poll]);
  expect(text).toBe("Q?\n- Yes ✅\n- No ❌\n! 20 poll");
  const back = one(text);
  expect([back.type, ...back.options.map((o) => o.text)]).toEqual(["poll", "Yes ✅", "No ❌"]);
});
