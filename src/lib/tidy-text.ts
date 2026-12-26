import { normalise } from "./engine";

const MARKED = /^([*\-•=~>!+–—]\s|\?$|(true|false|niet waar|(on)?waar|(on)?juist|fout)\.?$)/i;
const LETTERED = /^(?:[*\-•]\s+)?\(?([A-H])[).:]\s+(\S.*)$/i;
const ANSWER = /^(?:[*\-•>]\s+)?(?:(?:the\s+)?(?:right |correct )?answers?|(?:het\s+)?(?:juiste? |correcte? )?antwoord(?:en)?|oplossing|solution)\s*:\s*(\S.*)$/i;
const TICKED = /\s*(?:✅|✔️?|✓|☑️?|\((?:correct|right|juist|goed)\))$/iu;
const CHATTER = /^(sure|certainly|of course|absolutely|great|here|good luck|have fun|let me know|zeker|natuurlijk|uiteraard|prima|leuk|hier|veel (plezier|succes)|succes|laat (me|maar) weten)\b/i;

const tidyLine = (typed: string): string => {
  const line = typed.trim()
    .replace(/(\*\*|__)(?=\S)(.+?)(?<=\S)\1/g, "$2")
    .replace(/\\([*\-_#+=~>!.()[\]])/g, "$1");
  // A line across the page, and the fence around code.
  if (/^(```.*|([-*_])(\s*\2){2,})$/.test(line)) return "";
  const box = /^[*\-•]\s+\[([ x])\]\s+(\S.*)$/i.exec(line);
  if (box) return `${box[1] === " " ? "-" : "*"} ${box[2]}`;
  const counted = /^(?:#+\s+)?(?:question|vraag)\s+\d{1,3}\s*(?:[:.)–—-]\s*(.*))?$/i.exec(line);
  return counted ? (counted[1] ?? "") : line;
};

/** Options with letters, ticks or a line that names the answer, as the marks this app reads. */
function tidyAnswers(lines: string[]): string[] {
  const at = lines.findIndex((line, i) => i > 0 && ANSWER.test(line));
  const answer = at > 0 ? ANSWER.exec(lines[at]!)![1]!.trim() : null;
  const rest = at > 0 ? lines.toSpliced(at, 1) : lines;
  const isOption = (line: string, i: number) => i > 0 && (LETTERED.test(line) || /^[*\-•]\s/.test(line));
  const ticked = rest.some((line, i) => isOption(line, i) && TICKED.test(line));
  if (answer === null && !ticked) return lines;
  if (!rest.some(isOption)) {
    if (rest.slice(1).some((line) => MARKED.test(line) && !/^[>!]/.test(line))) return lines;
    return [...rest.slice(0, 1), MARKED.test(answer!) ? answer! : `= ${answer}`, ...rest.slice(1)];
  }
  const bare = (line: string) => (LETTERED.exec(line)?.[2] ?? line.replace(/^[*\-•]\s+/, "")).replace(TICKED, "").trim();
  // "B", "B) Ghent", "A and C", or the answer itself.
  const letters = answer === null ? [] : /^\(?[A-H]\)?(\s*(,|&|\+|en|and)\s*\(?[A-H]\)?)*\.?$/i.test(answer)
    ? answer.toUpperCase().match(/\b[A-H]\b/g) ?? []
    : [LETTERED.exec(answer)?.[1]?.toUpperCase()];
  const said = normalise(answer?.replace(TICKED, "") ?? "");
  let place = 0;
  let found = false;
  const marked = rest.map((line, i) => {
    if (!isOption(line, i)) return line;
    const letter = LETTERED.exec(line)?.[1]?.toUpperCase() ?? String.fromCodePoint(65 + place);
    place++;
    const right = answer === null ? TICKED.test(line) : letters.includes(letter) || normalise(bare(line)) === said;
    found ||= right;
    return `${right ? "*" : "-"} ${bare(line)}`;
  });
  // Better a question to repair than one with the wrong answer.
  return found ? marked : lines;
}

/**
 * What an AI assistant makes of a quiz, brought closer to the format of `parseQuizText`: without markdown,
 * with the answers right under their question. Says what it is not sure of by leaving it as it was.
 */
export function tidyText(source: string): string[][] {
  const blocks: string[][] = [];
  const raw = source.replace(/\r\n?/g, "\n").split("\n").map(tidyLine).join("\n").split(/\n\s*\n/)
    .map((block) => block.split("\n").map((line) => line.trim()).filter(Boolean))
    .filter((lines) => lines.length > 0);
  for (const lines of raw) {
    const before = blocks.at(-1);
    const isAnswer = (line: string) => MARKED.test(line) || LETTERED.test(line) || ANSWER.test(line);
    // An empty line between a question and its answers.
    if (before && lines.every(isAnswer) && (before.length === 1 || !before.slice(1).some((line) => isAnswer(line) && !/^[>!]/.test(line)) || lines.every((line) => /^[>!]\s/.test(line) || ANSWER.test(line)))) before.push(...lines);
    else blocks.push(lines);
  }
  const chatter = (lines: string[] | undefined) => lines?.length === 1 && !/[?]/.test(lines[0]!) && CHATTER.test(lines[0]!);
  if (blocks.length > 1 && chatter(blocks[0])) blocks.shift();
  if (blocks.length > 1 && chatter(blocks.at(-1))) blocks.pop();
  return blocks.map((lines) => {
    // A question over two lines, when the first one is clearly not all of it.
    const answers = lines.findIndex((line, i) => i > 0 && (MARKED.test(line) || LETTERED.test(line) || ANSWER.test(line)));
    const whole = answers === 2 && !/^#|\?$/.test(lines[0]!) ? [`${lines[0]} ${lines[1]}`, ...lines.slice(2)] : lines;
    return tidyAnswers(whole);
  });
}
