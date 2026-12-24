import { newId } from "./ids";
import { MAX_OPTIONS, TIME_CHOICES, newQuestion } from "./quiz";
import type { Question } from "./types";

/**
 * Questions as plain text, one block per question with an empty line between:
 *
 *   What is the capital of Belgium?
 *   * Brussels          right option
 *   - Antwerp           wrong option (only wrong ones: a poll)
 *   = Bruxelles         accepted typed answer, one per line
 *   ~ 828 m             estimate, with an optional unit
 *   true / false        true or false
 *   > Shown after the answer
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
- Extra cheese`;

/** Hand this to an AI assistant and paste back what it writes. */
export const AI_INSTRUCTIONS = `Write a quiz of 10 questions about [SUBJECT] in [LANGUAGE].
Reply with one code block in exactly this plain text format, with an empty line between questions.
Do not number the questions. Use 2 to 6 options, each under 60 characters.
* marks a right option, - a wrong one. A question with only - lines is a poll without a right answer.
= is an accepted typed answer. ~ is a number to estimate, with a unit. A line with only true or false is a true or false question.
> is an optional short fact shown after the answer. ! 30 double is optional: seconds to answer (10, 15, 20, 30, 45, 60 or 90) and double points.
Check every fact. Mix the kinds of question.

Example:

${EXAMPLE}`;

export type ParsedText = {
  questions: Question[];
  /** Things that could not be read, each naming its question. */
  problems: string[];
};

export function parseQuizText(source: string): ParsedText {
  const blocks = source
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .filter((line) => !/^\s*```/.test(line))
    .join("\n")
    .split(/\n\s*\n/)
    .map((block) => block.split("\n").map((line) => line.trim()).filter(Boolean))
    .filter((lines) => lines.length > 0);
  const questions: Question[] = [];
  const problems: string[] = [];
  blocks.forEach((lines, i) => {
    const result = parseBlock(lines);
    if (typeof result === "string") problems.push(`Question ${i + 1} (${lines[0]!.slice(0, 40)}): ${result}`);
    else questions.push(result);
  });
  return { questions, problems };
}

function parseBlock([first, ...rest]: string[]): Question | string {
  // Lists copied from elsewhere are often numbered. A year ("1969. ...") is not a list number.
  const prompt = first!.replace(/^\d{1,2}[.)]\s+/, "").slice(0, 240);
  if (/^[*\-=~>!]\s/.test(prompt)) return "starts without a question.";
  const options: { text: string; right: boolean }[] = [];
  const accepted: string[] = [];
  let estimate: { target: number; unit?: string } | undefined;
  let truth: boolean | undefined;
  let note: string | undefined;
  let seconds = 20;
  let double = false;

  for (const line of rest) {
    const [, mark, text] = /^([*\-•=~>!])\s*(.*)$/.exec(line) ?? [];
    if (mark && !text) return `nothing after "${mark}".`;
    if (!mark) {
      if (!/^(true|false)$/i.test(line)) return `cannot read "${line.slice(0, 40)}".`;
      truth = line.toLowerCase() === "true";
    } else if (mark === "=") accepted.push(text!.slice(0, 80));
    else if (mark === ">") note = text!.slice(0, 240);
    else if (mark === "~") {
      estimate = parseAmount(text!);
      if (!estimate) return `"${text}" is not a number.`;
    } else if (mark === "!") {
      double = /\bdouble\b/i.test(text!);
      const wanted = /\d+/.exec(text!)?.[0];
      if (wanted) seconds = TIME_CHOICES.find((t) => t >= Number(wanted)) ?? TIME_CHOICES.at(-1)!;
    } else options.push({ text: text!.slice(0, 120), right: mark === "*" });
  }

  const kinds = [options.length > 0, accepted.length > 0, estimate, truth !== undefined].filter(Boolean).length;
  if (kinds === 0) return "has no answers.";
  if (kinds > 1) return "mixes different kinds of answers.";
  const common = { prompt, seconds, note };
  if (truth !== undefined) {
    const q = newQuestion("boolean");
    return { ...q, ...common, double, correct: [q.options[truth ? 0 : 1]!.id] };
  }
  if (estimate) return { ...newQuestion("estimate"), ...common, double, ...estimate };
  if (accepted.length) return { ...newQuestion("text"), ...common, double, accepted: accepted.slice(0, 10) };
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

/** "12 500,5 km" and "12,500.5 km" both read as 12500.5. */
function parseAmount(text: string): { target: number; unit?: string } | undefined {
  const [, digits, unit] = /^([-+]?\d(?:[\d.,\s\u202f']*\d)?)\s*(.*)$/.exec(text) ?? [];
  if (!digits) return;
  let plain = digits.replace(/[\s\u202f']/g, "");
  const last = Math.max(plain.lastIndexOf(","), plain.lastIndexOf("."));
  if (last >= 0) {
    const mark = plain[last]!;
    const both = plain.includes(",") && plain.includes(".");
    // One mark with exactly three digits behind it is ambiguous; thousands are far likelier in a quiz.
    const grouping = !both && (plain.split(mark).length > 2 || (plain.length - last === 4 && !/^[-+]?0/.test(plain)));
    plain = grouping
      ? plain.replace(/[.,]/g, "")
      : `${plain.slice(0, last).replace(/[.,]/g, "")}.${plain.slice(last + 1)}`;
  }
  const target = Number(plain);
  return Number.isFinite(target) ? { target, unit: unit?.slice(0, 20) || undefined } : undefined;
}
