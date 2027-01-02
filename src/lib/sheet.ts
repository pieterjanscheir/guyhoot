import { newId } from "./ids";
import { MAX_OPTIONS, TIME_CHOICES, newQuestion } from "./quiz";
import type { ParsedText } from "./quiz-text";
import type { Question } from "./types";

/** Rows copied from a spreadsheet have a tab between the cells. */
export const isSheet = (source: string) => source.split("\n").some((line) => line.split("\t").length >= 4);

/** And no header: that may have numbers among its words, as in "Seconds (5, 10 or 20)". */
const isQuestion = (seconds = "", right = "") => /\d/.test(right) || /^\d+$/.test(seconds);

/**
 * One question per row, in the layout many quiz tools use for spreadsheets:
 * question, answers, seconds, and the numbers of the right answers ("1,3").
 * A first column with row numbers and a header are skipped.
 */
export function parseSheet(source: string, leftover = false): ParsedText {
  const out: ParsedText = { questions: [], problems: [], notes: [], failed: "" };
  const trimmed = (row: string[]) => row.slice(0, row.findLastIndex(Boolean) + 1);
  const rows = cells(source).map(trimmed);
  // The header ends in words, and so does any title above it. A question ends in its seconds and the number of its answer.
  const body = rows.slice(Math.max(0, rows.findIndex((row) => isQuestion(row.at(-2), row.at(-1)))));
  const numbered = body.every((row) => /^(\d{1,3}\.?)?$/.test(row[0] ?? ""));
  const failed: string[] = [];
  const skipped: (() => void)[] = [];
  rows.forEach((all, i) => {
    const row = numbered ? trimmed(all.slice(1)) : all;
    if (row.length === 0) return;
    const result = parseRow(row);
    if (typeof result !== "string") return void out.questions.push(result);
    const report = () => {
      out.problems.push(`Row ${i + 1} (${row[0]!.slice(0, 40)}): ${result}`);
      failed.push(all.join("\t"));
    };
    // The header, and any title above it. Unless it asks something.
    if (!leftover && out.questions.length + out.problems.length === 0 && !isQuestion(row.at(-2), row.at(-1)) && !(row.length > 2 && row[0]!.endsWith("?"))) skipped.push(report);
    else report();
  });
  // Nothing at all was read: better too much said than nothing. The first may still be a header.
  if (out.questions.length + out.problems.length === 0) skipped.slice(skipped.length > 1 ? 1 : 0).forEach((report) => report());
  return { ...out, failed: failed.join("\n") };
}

function parseRow([prompt, ...rest]: string[]): Question | string {
  const right = rest.pop() ?? "";
  const seconds = rest.pop() ?? "";
  const options = rest.map((text) => ({ id: newId(), text }));
  const kept = options.filter((o) => o.text);
  const marked = /^\d(\s*[.,;/& ]\s*\d)*$/.test(right) ? right.match(/\d/g)!.map((n) => options[Number(n) - 1]) : [];
  if (!prompt) return "has no question.";
  if (prompt.length > 240) return "is longer than 240 characters.";
  if (kept.length < 2) return "needs at least two options.";
  if (kept.length > MAX_OPTIONS) return `has more than ${MAX_OPTIONS} options.`;
  if (kept.some((o) => o.text.length > 120)) return "has an answer longer than 120 characters.";
  if (!/^\d+$/.test(seconds)) return "needs the seconds in the second to last column.";
  if (marked.length === 0 || !marked.every((o) => o?.text)) return "needs the number of a right answer in the last column, like 2 or 1,3.";
  return {
    ...newQuestion("choice"),
    prompt,
    seconds: TIME_CHOICES.find((t) => t >= Number(seconds)) ?? TIME_CHOICES.at(-1)!,
    options: kept,
    correct: kept.filter((o) => marked.includes(o)).map((o) => o.id),
  };
}

/** A cell with a line break or tab in it comes between quotes. Other quotes are just text. */
function cells(source: string): string[][] {
  const rows: string[][] = [[]];
  for (const [, quoted, plain, end] of source.replace(/\r\n?/g, "\n").matchAll(/(?:"((?:[^"]|"")*)"(?=[\t\n]|$)|([^\t\n]*))(\t|\n|$)/g)) {
    rows.at(-1)!.push((quoted?.replace(/""/g, '"') ?? plain ?? "").replace(/\s+/g, " ").trim());
    if (end === "\n") rows.push([]);
  }
  return rows;
}
