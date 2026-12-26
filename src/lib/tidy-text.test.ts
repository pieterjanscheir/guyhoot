import { expect, it, test } from "vitest";
import { tidyText } from "./tidy-text";

/** What comes out, one string per block. */
const tidy = (text: string) => tidyText(text).map((lines) => lines.join("|"));
const same = (...texts: string[]) => {
  for (const text of texts) expect(tidy(text), text).toEqual([text.replaceAll("\n", "|")]);
};

test.each([
  ["**Bold** and **more** of it?", "Bold and more of it?"],
  ["**Vraag 7: Wie?**", "Wie?"],
  ["2**3**2 and __init__", "2**3**2 and __init__"],
  ["____ is ____", "____ is ____"],
  ["_____", "_____"],
  ["# Vraag 1", "# Vraag 1"],
  ["2 ** 3 ** 4", "2 ** 3 ** 4"],
  [String.raw`a \* b \_ c \. d \[e\] \x`, String.raw`a * b _ c . d [e] \x`],
  ["Question 1: Who?", "Who?"],
  ["### Vraag 12. Wie?", "Wie?"],
  ["Vraag 3 - Wie?", "Wie?"],
  ["Question 4) Who?", "Who?"],
  ["Question 1234: Who?", "Question 1234: Who?"],
  ["Vraag 5 is moeilijk?", "Vraag 5 is moeilijk?"],
  ["Een vraag 5: wie?", "Een vraag 5: wie?"],
  ["- [x] Yes", "* Yes"],
  ["*   [X]   Yes", "* Yes"],
  ["- [ ] No", "- No"],
  ["- [y] No", "- [y] No"],
  ["a - [x] b", "a - [x] b"],
  ["  spaces  ", "spaces"],
])("%s", (line, clean) => expect(tidy(line)).toEqual([clean]));

it("takes lines and fences as empty lines", () => {
  for (const between of ["---", "***", "* * *", "-----", "```", "```text", " \t", "\r\n"]) expect(tidy(`A?\ntrue\n${between}\nB?\ntrue`), between).toEqual(["A?|true", "B?|true"]);
  same("A?\n- -", "A?\n--", "A?\n--- x", "A?\nx ---", "A?\nx ```");
  expect(tidy("")).toEqual([]);
});

const options = "Q?\nA) one\nB) two\nC) three\n";
it("marks the option that the answer names", () => {
  for (const said of [
    "Answer: B", "answers: b", "The right answer: B", "The  correct answer : (B)", "Correct answer:B.", "- Answer: B", ">  Answer: B", "• Solution: B",
    "Antwoord: B", "Antwoorden: B", "Juiste antwoord: B", "Juist antwoord: B", "Het correcte antwoord: B", "Het  correct antwoord: B", "Oplossing:  B", "Answer: B) two", "Answer: B. wrong text", "Answer: two", "Answer: TWO ✅",
  ]) expect(tidy(options + said), said).toEqual(["Q?|- one|* two|- three"]);
  for (const said of ["A, C", "A and C", "a en c", "A & C", "A + C", "(A), (C)", "A,C."]) expect(tidy(`${options}Answer: ${said}`), said).toEqual(["Q?|* one|- two|* three"]);
  for (const shape of ["A. one\nB. two\nC. three", "(A) one\n(B) two\n(C) three", "a: one\nb: two\nc: three", "- A)  one\n-  B) two\n• C) three"])
    expect(tidy(`Q?\n${shape}\nAnswer: C`), shape).toEqual(["Q?|- one|- two|* three"]);
  expect(tidy(`${options}Answer: B\n> Fact\n! 30`)).toEqual(["Q?|- one|* two|- three|> Fact|! 30"]);
  // Above the options too.
  expect(tidy("Q?\nAnswer: B\nA) one\nB) two")).toEqual(["Q?|- one|* two"]);
});

it("marks what has a tick", () => {
  for (const tick of [" ✅", "✅", " ✔️", " ✔", " ✓", " ☑️", " ☑", " (correct)", " (Right)", " (juist)", " (goed)"]) expect(tidy(`Q?\nA) one\nB) two${tick}`), tick).toEqual(["Q?|- one|* two"]);
  same("Q?\n- one\n- ✅ two", "Q?\n- one\n- (correct) two", "Is this ✅\n- one\n- two");
});

it("reads an answer without options as a typed one", () => {
  expect(tidy("Q?\nAnswer: two")).toEqual(["Q?|= two"]);
  expect(tidy("Q?\nAnswer: B")).toEqual(["Q?|= B"]);
  for (const mark of ["true", "Niet waar.", "waar", "onwaar", "juist", "onjuist", "fout", "~ 12 km"]) expect(tidy(`Q?\nAnswer: ${mark}`), mark).toEqual([`Q?|${mark}`]);
  expect(tidy("Q?\n> Fact\nAnswer: two")).toEqual(["Q?|= two|> Fact"]);
});

it("leaves alone what it is not sure of", () => {
  expect(tidy("Q?\nAnswer: ")).toEqual(["Q?|Answer:"]);
  same(
    `${options}Answer: four`, `${options}Answer: D`, options.trim(), "Q?\n~ 12\nAnswer: 13", "Answer: B\n- one\n- two", "Q?\nMy answer: B", "Q?\nAnswer:", "Q?\nI) one", "Q?\nAB) one", "Q?\nA)one", "Q?\nPlan A) one",
    "Q?\n* A) one\n- B) two", "Q?\n= one\n= two", "Q?\n+ one\n+ two\n+ three",
  );
});

it("takes a letter only for the letter of an option", () => {
  const text = "Q?\n- vitamin B\n- Plan A) one\n- B vitamin";
  for (const [said, right] of [["vitamin B", 1], ["B vitamin", 3], ["Plan A) one", 2]] as const)
    expect(tidy(`${text}\nAnswer: ${said}`), said).toEqual([["Q?", "vitamin B", "Plan A) one", "B vitamin"].map((line, i) => (i === 0 ? line : `${i === right ? "*" : "-"} ${line}`)).join("|")]);
  // A tick is enough, without an answer that would be another one.
  expect(tidy("Q?\n- \u2026\n- two ✅")).toEqual(["Q?|- \u2026|* two"]);
});

/** Which options are right, by the line that names the answer. */
const of = (list: string, answer: string) => tidy(`Q?\n${list.split(" / ").map((text) => `- ${text}`).join("\n")}\nAnswer: ${answer}`)[0]!.split("|").filter((line) => line.startsWith("* ")).map((line) => line.slice(2));

it("does not touch what is marked, and never guesses", () => {
  same("Which side?\n* Left\n- Right (right)", "Q?\n* One\n* Two ✓\n- Three", "Q?\n* one\n- two\nAnswer: two");
  expect(of("C / C++ / C#", "C++")).toEqual(["C++"]);
  expect(of("5 / -5 / 5%", "-5")).toEqual(["-5"]);
  expect(of("5 / 5% / 6", "5")).toEqual(["5"]);
  expect(of("🍎 / 🍌", "🍌")).toEqual(["🍌"]);
  expect(of("+ / %", "/")).toEqual([]);
  expect(of("A / C / D / K", "D")).toEqual(["D"]);
  // Without letters on the options, a letter is no place in the list.
  for (const [list, answer] of [["A / C / D / K", "B"], ["C++ / Java / Python", "C"], ["B+ / A- / O+", "A"], ["Vitamin C / Vitamin D", "A"], ["one / two / three", "C"]] as const) expect(of(list, answer), list).toEqual([]);
  expect(of("A. Einstein / I. Newton / A. Merckx", "A. Einstein")).toEqual(["A. Einstein"]);
  expect(of("Café / Bar", "cafe!")).toEqual(["Café"]);
  // Two that are alike, and a letter that is not there.
  expect(of("Café / Cafe. / Bar", "cafe!")).toEqual([]);
  expect(of("one / two", "A and D")).toEqual([]);
  same(`${options}Answer: A and D`, `${options}Answer: D) four`, "Q?\nA) one\nC) three\nAnswer: A");
  expect(tidy("Q?\n- E. coli ✅\n- Yeast")).toEqual(["Q?|* E. coli|- Yeast"]);
});

it("takes a heading with answers for a question", () => {
  expect(tidy("### 1. What?\n= it")).toEqual(["1. What?|= it"]);
  same("## Round\n> Text\n! 5", "# Round", "# is called?\n* sharp");
});

it("puts answers under their question, over an empty line", () => {
  for (const answers of ["* one\n- two", "– one\n— two", "A) one\nB) two", "= one", "~ 12", "?", "true", "+ one\n+ two"]) expect(tidy(`Q?\n\n${answers}`), answers).toEqual([`Q?|${answers.replaceAll("\n", "|")}`]);
  expect(tidy("Q?\n\nA) one\nB) two\n\nAnswer: B\n\n> Fact\n\nNext?\n\ntrue")).toEqual(["Q?|- one|* two|> Fact", "Next?|true"]);
  expect(tidy("Q?\n> Fact\n\n* one\n- two")).toEqual(["Q?|> Fact|* one|- two"]);
  expect(tidy("Q?\nMore of it\n\n* one\n- two")).toEqual(["Q?|More of it|* one|- two"]);
  expect(tidy("Q?\nMore of it\n= x > y\n\n* one\n- two")).toHaveLength(2);
  expect(tidy("Q?\n= one\n\n> Fact\n= two")).toHaveLength(2);
  expect(tidy("Q?\n= one\n\n= 5 > 4")).toHaveLength(2);
  // Two sets of answers are two questions, one of them without a question.
  expect(tidy("Q?\n* one\n- two\n\n* three\n- four")).toEqual(["Q?|* one|- two", "* three|- four"]);
  expect(tidy("* one\n- two")).toEqual(["* one|- two"]);
  expect(tidy("Q?\n\nTrue friends?\n\n?!")).toEqual(["Q?", "True friends?", "?!"]);
});

it("puts a question over two lines together", () => {
  expect(tidy("Look.\nWho?\n* one\n- two")).toEqual(["Look. Who?|* one|- two"]);
  expect(tidy("Look.\nWho?\nA) one\nB) two\nAnswer: A")).toEqual(["Look. Who?|* one|- two"]);
  expect(tidy("Why? Look.\nWho?\n* one\n- two")).toEqual(["Why? Look. Who?|* one|- two"]);
  expect(tidy("Song #1.\nWho?\n* one\n- two")).toEqual(["Song #1. Who?|* one|- two"]);
  same("Look?\nWho\n* one\n- two", "Look.\nWell.\nWho?\n* one", "# Round\nWho?\n> Text", "Look.\nWho?");
});

it("leaves out what an assistant says around the quiz", () => {
  for (const chat of ["Sure! Here is your quiz:", "Certainly.", "Here:", "Zeker, hier is je quiz!", "Great, 10 questions about otters", "Natuurlijk", "Veel plezier!", "Veel succes", "Laat me weten of dit goed is.", "Laat maar weten", "Good luck!", "Have fun", "Of course!", "Prima.", "Let me know"]) {
    expect(tidy(`${chat}\n\nQ?\ntrue`), chat).toEqual(["Q?|true"]);
    expect(tidy(`Q?\ntrue\n\n${chat}`), chat).toEqual(["Q?|true"]);
    expect(tidy(chat), chat).toEqual([chat]);
  }
  // A question, something in the middle, another word, or one with answers.
  for (const [text, blocks] of [["Here are two questions?\n\nQ?\ntrue", 2], ["Q?\ntrue\n\nSure!\n\nR?\ntrue", 3], ["Hier werd Napoleon verslagen.\n\nQ?\ntrue", 2], ["Surely not\n\nQ?\ntrue", 2], ["Not sure\n\nQ?\ntrue", 2], ["Here is a quiz about the sea.\ntrue\n\nQ?\ntrue", 2]] as const) expect(tidy(text), text).toHaveLength(blocks);
});

it("reads slanted lines, and leaves our own text as it is", () => {
  expect(tidy("Q?\n- one\n- two\n*Answer: two*")).toEqual(["Q?|- one|* two"]);
  expect(tidy("Q?\n* one\n- two\n_Fun fact: so it is._")).toEqual(["Q?|* one|- two|Fun fact: so it is."]);
  same("Q?\n* one *\n- *two", "# Rebus\n> Antwoord: 42", "Morse?\n* - --", "Q?\n- Ja ✅\n- Nee ❌\n! 20 poll", "a * b *");
});

it("only reads marks at the start of a line", () => {
  same(
    "Q?\n* a - b\n- c",
    "Q?\n- a - b\n* c",
    "Q?\n- Wow! a poll\n- see (b) this\n- *a* or *b*",
    "Which ## sign?\n* one\n- two",
  );
  expect(tidy("Q?\n- wow! a poll\n- two\nAnswer: two")).toEqual(["Q?|- wow! a poll|* two"]);
  expect(tidy("## Q?\n- a > b\n- c\nAnswer: c")).toEqual(["Q?|- a > b|* c"]);
  expect(of("one / ONE", "one")).toEqual([]);
  expect(of("one / two", "see plan B")).toEqual([]);
});
