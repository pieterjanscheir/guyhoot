import { newId } from "./ids";
import { MAX_OPTIONS, TIME_CHOICES, newQuestion } from "./quiz";
import type { ParsedText } from "./quiz-text";

/** Rows copied from a spreadsheet have a tab between the cells. */
export const isSheet = (source: string) => source.split("\n").some((line) => line.split("\t").length >= 4);

/** And no header: that may have numbers among its words, as in "Seconds (5, 10 or 20)". */
const isQuestion = (seconds = "", right = "") => /\d/.test(right) || /^\d+$/.test(seconds);

/**
 * One question per row, in the layout many quiz tools use for spreadsheets:
 * question, answers, seconds, and the numbers of the right answers ("1,3").
 * A first column with row numbers and a header are skipped.
 */
export function parseSheet(source: string): ParsedText {
  const out: ParsedText = { questions: [], problems: [], notes: [] };
  const trimmed = (row: string[]) => row.slice(0, row.findLastIndex(Boolean) + 1);
  const rows = cells(source).map(trimmed);
  // The header ends in words, and so does any title above it. A question ends in its seconds and the number of its answer.
  const body = rows.slice(Math.max(0, rows.findIndex((row) => isQuestion(row.at(-2), row.at(-1)))));
  const numbered = body.every((row) => /^(\d{1,3}\.?)?$/.test(row[0] ?? ""));
  rows.forEach((all, i) => {
    const row = numbered ? trimmed(all.slice(1)) : all;
    if (row.length === 0) return;
    const [prompt, ...rest] = row as [string, ...string[]];
    const right = rest.pop() ?? "";
    const seconds = rest.pop() ?? "";
    // The header, and any title above it.
    if (out.questions.length + out.problems.length === 0 && !isQuestion(seconds, right)) return;
    const problem = (text: string) => void out.problems.push(`Row ${i + 1} (${prompt.slice(0, 40)}): ${text}`);

    const options = rest.map((text) => ({ id: newId(), text }));
    const kept = options.filter((o) => o.text);
    const marked = /^\d(\s*[.,;/& ]\s*\d)*$/.test(right) ? right.match(/\d/g)!.map((n) => options[Number(n) - 1]) : [];
    if (!prompt) return problem("has no question.");
    if (prompt.length > 240) return problem("is longer than 240 characters.");
    if (kept.length < 2) return problem("needs at least two options.");
    if (kept.length > MAX_OPTIONS) return problem(`has more than ${MAX_OPTIONS} options.`);
    if (kept.some((o) => o.text.length > 120)) return problem("has an answer longer than 120 characters.");
    if (!/^\d+$/.test(seconds)) return problem("needs the seconds in the second to last column.");
    if (marked.length === 0 || !marked.every((o) => o?.text)) return problem("needs the number of a right answer in the last column, like 2 or 1,3.");
    out.questions.push({
      ...newQuestion("choice"),
      prompt,
      seconds: TIME_CHOICES.find((t) => t >= Number(seconds)) ?? TIME_CHOICES.at(-1)!,
      options: kept,
      correct: kept.filter((o) => marked.includes(o)).map((o) => o.id),
    });
  });
  return out;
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
