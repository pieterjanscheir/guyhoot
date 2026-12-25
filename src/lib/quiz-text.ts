import { amount, normalise } from "./engine";
import { newId } from "./ids";
import { MAX_OPTIONS, TIME_CHOICES, newQuestion } from "./quiz";
import { isSheet, parseSheet } from "./sheet";
import type { Question } from "./types";

/**
 * Questions as plain text, one block per question with an empty line between:
 *
 *   What is the capital of Belgium?
 *   * Brussels          right option
 *   - Antwerp           wrong option (only wrong ones: a poll)
 *   = Bruxelles         accepted typed answer, one per line
 *   ~ 828 m             estimate, with an optional unit
 *   true / false        true or false, also "waar" / "niet waar"
 *   + First             things to put in order, first one first
 *   ?                   word cloud: everyone types a word
 *   > Shown after the answer
 *   # Round two         a slide without a question; > adds a text to it
 *   ! 30 double         seconds and/or double points
 */
export const EXAMPLE = `What is the capital of Belgium?
* Brussels
- Antwerp
- Ghent
> It has 19 municipalities.

An owl can turn its head all the way round.
false

Which animal sleeps upside down?
= bat
= a bat

How tall is the Atomium?
~ 102 m

Best pizza topping?
- Mushrooms
- Pineapple
- Extra cheese

Put these planets in order, closest to the Sun first.
+ Venus
+ Mars
+ Jupiter

This evening in one word?
?`;

export const EXAMPLE_NL = `Wat is de hoofdstad van België?
* Brussel
- Antwerpen
- Gent
> Brussel telt 19 gemeenten.

Een uil kan zijn kop helemaal ronddraaien.
niet waar

Welk dier slaapt ondersteboven?
= vleermuis
= een vleermuis

Hoe hoog is het Atomium?
~ 102 m

Lekkerste op pizza?
- Champignons
- Ananas
- Extra kaas

Zet deze planeten op volgorde, dichtst bij de zon eerst.
+ Venus
+ Mars
+ Jupiter

Deze avond in één woord?
?`;

/** Hand this to an AI assistant and paste back what it writes. */
export const AI_INSTRUCTIONS = `Write a quiz of 10 questions about [SUBJECT] in [LANGUAGE].
Reply with one code block in exactly this plain text format, with an empty line between questions.
Do not number the questions. Use 2 to 6 options, each under 60 characters.
* marks a right option, - a wrong one. A question with only - lines is a poll without a right answer.
= is an accepted typed answer. ~ is one number to estimate, with a unit: no thousands separators, at most two decimals. A line with only true or false is a true or false question. + is a thing to put in order, listed in the right order (3 to 6 of them). A line with only ? asks everyone for one word.
> is an optional short fact shown after the answer. ! 30 double is optional: seconds to answer (10, 15, 20, 30, 45, 60, 90, 120 or 180) and double points.
A block that starts with # is a slide without a question, such as # Round two, with > for a line of text under it. Use one only between rounds.
Check every fact. Mix the kinds of question.

Example:

${EXAMPLE}`;

export type ParsedText = {
  questions: Question[];
  /** Things that could not be read, each naming its question. */
  problems: string[];
  /** How doubtful numbers were read. */
  notes: string[];
};

export function parseQuizText(source: string): ParsedText {
  if (isSheet(source)) return parseSheet(source);
  const blocks = source
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => (/^\s*```/.test(line) ? "" : line))
    .join("\n")
    .split(/\n\s*\n/)
    .map((block) => block.split("\n").map((line) => line.trim()).filter(Boolean))
    .filter((lines) => lines.length > 0);
  const questions: Question[] = [];
  const problems: string[] = [];
  const notes: string[] = [];
  // Lists are often numbered, from any number; "24. December" stands alone, so it stays.
  const listed = blocks.map((lines) => /^(\d{1,3})[.)]\s+(?=\S)/.exec(lines[0]!));
  const numbers = listed.map((m) => (m ? Number(m[1]) : NaN));
  const isList = listed.filter(Boolean).length * 2 > blocks.length;
  blocks.forEach((lines, i) => {
    const n = numbers[i]!;
    if (listed[i] && (n === 1 || (isList && (numbers.slice(0, i).includes(n - 1) || numbers.slice(i + 1).includes(n + 1))))) lines[0] = lines[0]!.slice(listed[i]![0].length);
    const name = `Question ${i + 1} (${lines[0]!.slice(0, 40)})`;
    const result = parseBlock(lines, (note) => notes.push(`${name}: ${note}`));
    if (typeof result === "string") problems.push(`${name}: ${result}`);
    else questions.push(result);
  });
  return { questions, problems, notes };
}

function parseBlock([first, ...rest]: string[], remark: (note: string) => void): Question | string {
  const prompt = first!;
  if (prompt.length > 240) return "is longer than 240 characters.";
  if (/^[*\-=~>!+]\s/.test(prompt)) return "starts without a question.";
  const options: { text: string; right: boolean }[] = [];
  const accepted: string[] = [];
  let estimate: { target: number; unit?: string } | undefined;
  const ordered: string[] = [];
  let cloud = false;
  let truth: boolean | undefined;
  let note: string | undefined;
  let seconds = 20;
  let double = false;

  for (const line of rest) {
    const [, mark, text] = /^([*\-•=~>!+])\s*(.*)$/.exec(line) ?? [];
    if (mark && !text) return `has nothing after "${mark}".`;
    const limit = mark === ">" ? 240 : mark === "=" ? 80 : 120;
    if (mark && text!.length > limit) return `"${text!.slice(0, 30)}…" is longer than ${limit} characters.`;
    if (line === "?") cloud = true;
    else if (!mark) {
      if (!/^(true|false|(niet )?waar|juist|fout)$/i.test(line)) return `cannot read "${line.slice(0, 40)}".`;
      if (truth !== undefined) return "says true or false twice.";
      truth = /^(true|waar|juist)$/i.test(line);
    } else if (mark === "+") ordered.push(text!);
    else if (mark === "=") accepted.push(text!);
    else if (mark === ">") {
      if (note) return "has two facts.";
      note = text;
    }
    else if (mark === "~") {
      if (estimate) return "has two numbers.";
      const parsed = parseAmount(text!);
      if (!parsed) return `"${text}" is not one plain number with a unit, like 102 m.`;
      const { unsure, ...value } = parsed;
      estimate = value;
      if (unsure) remark(`"${text}" is read as ${amount(value.target, value.unit)}.`);
    } else if (mark === "!") {
      double = /\b(double|dubbel)\b/i.test(text!);
      const wanted = /\d+/.exec(text!)?.[0];
      if (wanted) seconds = TIME_CHOICES.find((t) => t >= Number(wanted)) ?? TIME_CHOICES.at(-1)!;
    } else options.push({ text: text!, right: mark === "*" });
  }

  const kinds = [options.length > 0, accepted.length > 0, estimate, truth !== undefined, ordered.length > 0, cloud].filter(Boolean).length;
  const slide = /^#+\s+(.*)$/.exec(prompt)?.[1];
  if (kinds === 0 && slide) return { ...newQuestion("slide"), prompt: slide, note };
  if (kinds === 0) return "has no answers.";
  if (kinds > 1) return "mixes different kinds of answers.";
  const common = { prompt, seconds, note };
  if (truth !== undefined) {
    const q = newQuestion("boolean");
    return { ...q, ...common, double, correct: [q.options[truth ? 0 : 1]!.id] };
  }
  if (estimate) return { ...newQuestion("estimate"), ...common, double, ...estimate };
  if (cloud) return { ...newQuestion("cloud"), ...common };
  if (ordered.length) {
    if (ordered.length < 3) return "needs at least three things to put in order.";
    if (ordered.length > MAX_OPTIONS) return `has more than ${MAX_OPTIONS} things to put in order.`;
    if (new Set(ordered.map((t) => normalise(t) || t)).size < ordered.length) return "has two things that are the same.";
    return { ...newQuestion("order"), ...common, double, options: ordered.map((text) => ({ id: newId(), text })) };
  }
  if (accepted.length > 10) return "has more than 10 accepted answers.";
  if (accepted.length) return { ...newQuestion("text"), ...common, double, accepted };
  if (options.length < 2) return "needs at least two options.";
  if (options.length > MAX_OPTIONS) return `has more than ${MAX_OPTIONS} options.`;
  const withIds = options.map((o) => ({ ...o, id: newId() }));
  const correct = withIds.filter((o) => o.right).map((o) => o.id);
  return {
    ...newQuestion(correct.length ? "choice" : "poll"),
    ...common,
    double: double && correct.length > 0,
    options: withIds.map(({ id, text }) => ({ id, text })),
    correct,
  };
}

const NUMBER = new RegExp(
  "^([-+]?)" +
    // Thousands in groups of three with one kind of mark, or plain digits.
    "(?:([1-9]\\d{0,2}(?:([ \\u00a0\\u202f'.,])\\d{3})(?:\\3\\d{3})*)|(\\d+))" +
    "(?:[.,](\\d+))?" +
    // A unit never looks like more number, so ranges, dates and "1e6" are refused.
    "(?:\\s*((?![eE][-+]?\\d)[\\p{L}%\u2030\u00b0\u20ac$\u00a3\u00b5].*))?$",
  "u",
);

/** "12 500,5 km" and "12,500.5 km" both read as 12500.5. */
function parseAmount(text: string): { target: number; unit?: string; unsure: boolean } | undefined {
  const [match, sign, grouped, mark, plain, decimals, unit] = NUMBER.exec(text) ?? [];
  if (match === undefined || /\s\d/.test(unit ?? "")) return;
  const whole = plain ?? grouped!.replace(/\D/g, "");
  return {
    target: Number(`${sign}${whole}${decimals ? `.${decimals}` : ""}`),
    unit: unit?.trim().slice(0, 20) || undefined,
    // "8.849" is 8849 in Belgium and 8.849 in English. Thousands are likelier in a quiz, but say so.
    unsure: !decimals && (mark === "." || mark === ",") && whole.length <= 6,
  };
}
