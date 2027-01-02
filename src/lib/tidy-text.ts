import { normalise } from "./engine";

const MARKED = /^([*\-•=~>!+%–—]\s|\?$|(true|false|niet waar|(on)?waar|(on)?juist|fout)\.?$)/i;
const LETTERED = /^(?:[*\-•]\s+)?\(?([A-H])[).:]\s+(\S.*)$/i;
const ANSWER = /^(?:[*\-•>]\s+)?(?:(?:the\s+)?(?:right |correct )?answers?|(?:het\s+)?(?:juiste? |correcte? )?antwoord(?:en)?|oplossing|solution)\s*:\s*(\S.*)$/i;
export const TICKED = /\s*(?:✅|✔️?|✓|☑️?|\((?:correct|right|juist|goed)\))$/iu;
const CHATTER = /^((sure|certainly|of course|absolutely|great|zeker|natuurlijk|uiteraard|prima|here|hier)\b(.*\b(quiz|questions|vragen)\b.*|\W*)|(good luck|have fun|let me know|veel (plezier|succes)|laat (me|maar) weten)\b.*)$/i;
const BULLET = /^[*\-•]\s+/;

const tidyLine = (typed: string): string => {
  const line = typed.trim()
    // Not 2**3**2, and not a blank to fill in.
    .replace(/(?<![\w*])\*\*(?=[^\s*])(.+?)(?<=[^\s*])\*\*/g, "$1")
    .replace(/\\([*\-_#+=~>!.()[\]])/g, "$1");
  const slanted = /^([*_])(?![\s*_])(.*[^\s*_])\1$/.exec(line);
  if (slanted) return tidyLine(slanted[2]!);
  // A line across the page, and the fence around code. A line of underscores is a blank to fill in.
  if (/^(```.*|([-*])(\2{2,}|( \2){2,}))$/.test(line)) return "";
  const box = /^[*\-•]\s+\[([ x])\]\s+(\S.*)$/i.exec(line);
  if (box) return `${box[1] === " " ? "-" : "*"} ${box[2]}`;
  // One # is a slide of our own.
  const counted = /^(?:##+\s+)?(?:question|vraag)\s+\d{1,3}\s*(?:[:.)–—-]\s*(.*))?$/i.exec(line);
  return counted ? (counted[1] ?? "") : line;
};

/** Which of the options an answer names. None when that is not certain. */
function named(answer: string, options: string[], labelled: boolean): number[] {
  const letters = /^\(?[A-H]\)?(\s*(,|&|\+|en|and)\s*\(?[A-H]\)?)*\.?$/i.test(answer) ? answer.toUpperCase().match(/\b[A-H]\b/g)! : [];
  const places = letters.map((letter) => letter.codePointAt(0)! - 65);
  if (labelled) {
    const label = LETTERED.exec(answer)?.[1]?.toUpperCase();
    if (label && label.codePointAt(0)! - 65 < options.length) return [label.codePointAt(0)! - 65];
    if (places.length > 0) return places.every((place) => place < options.length) ? places : [];
  }
  // The text itself, and only then something like it: C++ is not C. A letter without letters to point at is only itself.
  for (const same of letters.length > 0 ? [(text: string) => text.toLowerCase()] : [(text: string) => text.toLowerCase(), normalise]) {
    const wanted = same(answer);
    const found = options.flatMap((text, i) => (wanted && same(text) === wanted ? [i] : []));
    if (found.length > 0) return found.length === 1 ? found : [];
  }
  return [];
}

/** Options with letters, ticks or a line that names the answer, as the marks this app reads. */
function tidyAnswers(lines: string[]): string[] {
  // Our own slide, or a poll that says it is one.
  if (lines[0]!.startsWith("# ") || lines.some((line) => /^!.*\bpoll$/.test(line))) return lines;
  const at = lines.findIndex((line, i) => i > 0 && ANSWER.test(line));
  const answer = at > 0 ? ANSWER.exec(lines[at]!)![1]!.replace(TICKED, "") : null;
  const rest = at > 0 ? lines.toSpliced(at, 1) : lines;
  const isOption = (line: string, i: number) => i > 0 && (LETTERED.test(line) || BULLET.test(line));
  const options = rest.filter(isOption);
  if (options.length === 0) {
    if (answer === null || rest.slice(1).some((line) => MARKED.test(line) && !/^[>!%]/.test(line))) return lines;
    return [rest[0]!, MARKED.test(answer) ? answer : `= ${answer}`, ...rest.slice(1)];
  }
  // Right and wrong are marked already.
  if (options.some((line) => line.startsWith("*")) && options.some((line) => /^[-•]/.test(line))) return lines;
  // A letter is only a letter in a row of them: "E. coli" is not.
  const labelled = options.every((line, i) => LETTERED.exec(line)?.[1]?.toUpperCase() === String.fromCodePoint(65 + i));
  if (!labelled && !options.every((line) => BULLET.test(line))) return lines;
  const texts = options.map((line) => (labelled ? LETTERED.exec(line)![2]! : line.replace(BULLET, "")));
  const bare = texts.map((text) => text.replace(TICKED, ""));
  const right = answer === null ? texts.flatMap((text, i) => (TICKED.test(text) ? [i] : [])) : named(answer, bare, labelled);
  // Better a question to repair than one with the wrong answer.
  if (right.length === 0) return lines;
  let place = -1;
  return rest.map((line, i) => (isOption(line, i) ? `${right.includes(++place) ? "*" : "-"} ${bare[place]}` : line));
}

/**
 * What an AI assistant makes of a quiz, brought closer to the format of `parseQuizText`: without markdown,
 * with the answers right under their question. Says what it is not sure of by leaving it as it was.
 */
export function tidyText(source: string): string[][] {
  const isAnswer = (line: string) => MARKED.test(line) || LETTERED.test(line) || ANSWER.test(line);
  const blocks: string[][] = [];
  const raw = source.replace(/\r\n?/g, "\n").split("\n").map(tidyLine).join("\n").split(/\n\s*\n/)
    .map((block) => block.split("\n").filter(Boolean))
    .filter((lines) => lines.length > 0);
  for (const lines of raw) {
    const before = blocks.at(-1);
    // An empty line between a question and its answers.
    if (before && lines.every(isAnswer) && (!before.slice(1).some((line) => isAnswer(line) && !/^[>!%]/.test(line)) || lines.every((line) => /^[>!%]\s/.test(line) || ANSWER.test(line)))) before.push(...lines);
    else blocks.push(lines);
  }
  const chatter = (lines: string[] | undefined) => lines?.length === 1 && !/[?]/.test(lines[0]!) && CHATTER.test(lines[0]!);
  if (blocks.length > 1 && chatter(blocks[0])) blocks.shift();
  if (blocks.length > 1 && chatter(blocks.at(-1))) blocks.pop();
  return blocks.map((lines) => {
    // A question over two lines, when the first one is clearly not all of it.
    const answers = lines.findIndex((line, i) => i > 0 && isAnswer(line));
    const whole = answers === 2 && !/^#|\?$/.test(lines[0]!) ? [`${lines[0]} ${lines[1]}`, ...lines.slice(2)] : [...lines];
    // A heading with answers below it is a question, not a slide. One # is a slide of our own.
    if (whole.slice(1).some((line) => isAnswer(line) && !/^[>!%]/.test(line))) whole[0] = whole[0]!.replace(/^##+\s+/, "");
    return tidyAnswers(whole);
  });
}
