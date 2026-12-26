import { isScored, isTyped, normalise } from "./engine";
import { newId } from "./ids";
import { MAX_SPOT, MIN_SPOT, place, type Spot } from "./spot";
import type { Question, QuestionType, Quiz } from "./types";

export const MAX_OPTIONS = 6;
export const MAX_ACCEPTED = 10;
export const MAX_QUESTIONS = 100;
export const CHANGED_ELSEWHERE =
  "This quiz was changed on another device, so your last edit is not saved. Reload to see the newest version.";
/** More than the largest quiz the editor can make. The server reads the whole quiz at every step of a game. */
const MAX_SIZE = 500_000;

/** Answers counted as right during a game come on top of those of the editor: one for each player at most. */
const MAX_COUNTED = 200;

/** Whether the app could have made it. Someone who writes to the server directly can send anything. */
export function reasonable(quiz: Quiz): boolean {
  return JSON.stringify(quiz).length <= MAX_SIZE && quiz.id.length <= 64 && quiz.questions.every((q) =>
    q.seconds >= 1 && q.seconds <= 600
    && (q.minutes ?? 1) >= 1 && (q.minutes ?? 1) <= 60
    && q.options.length <= MAX_OPTIONS && q.correct.length <= MAX_OPTIONS && q.accepted.length <= MAX_COUNTED
    && [q, ...q.options].every(({ id }) => id.length <= 64));
}

export const TIME_CHOICES = [10, 15, 20, 30, 45, 60, 90, 120, 180];
/** Minutes for a break. */
export const BREAKS = [1, 2, 3, 5, 10, 15, 20, 30];

export function newQuestion(type: QuestionType = "choice"): Question {
  const options =
    isTyped({ type }) || type === "slide"
      ? []
      : type === "boolean"
        ? ["True", "False"].map((text) => ({ id: newId(), text }))
        : ["", "", "", ""].map((text) => ({ id: newId(), text }));
  return {
    id: newId(),
    type,
    prompt: "",
    seconds: 20,
    double: false,
    options,
    correct: type === "boolean" ? [options[0]!.id] : [],
    accepted: type === "text" ? [""] : [],
  };
}

export const isBlank = (q: Question): boolean =>
  !q.image &&
  !q.clip &&
  !q.options.some((o) => o.image) &&
  q.target === undefined &&
  !q.spot &&
  ![q.prompt, q.note ?? "", q.cue ?? "", q.unit ?? "", ...q.accepted, ...(q.type === "boolean" ? [] : q.options.map((o) => o.text))].some((text) => text.trim());

/**
 * Like `changeType`, and back to a type brings back what was filled in for it.
 * `before` is the question as it last was with that type.
 */
export function switchType(q: Question, type: QuestionType, before?: Question): Question {
  const next = changeType(q, type);
  if (next === q || !before) return next;
  // Options that came along from another type may have changed since. Blank ones are of no use.
  const brought = LISTS.has(q.type) && LISTS.has(type) && next.options.some((o) => o.text.trim() || o.image);
  const options = brought ? next.options : before.options;
  const samePicture = before.image === q.image;
  return {
    ...next,
    options,
    correct: before.correct.filter((id) => options.some((o) => o.id === id)),
    accepted: before.accepted,
    target: before.target,
    minutes: before.minutes,
    unit: before.unit,
    spot: samePicture ? before.spot : undefined,
    // The type in between may not have had these.
    double: isScored(q) ? next.double : before.double,
  };
}

/** Types with options of your own. */
const LISTS = new Set<QuestionType>(["choice", "poll", "order"]);

/** Switch type while keeping whatever still makes sense. */
export function changeType(q: Question, type: QuestionType): Question {
  if (q.type === type) return q;
  const fresh = newQuestion(type);
  const swapsOptions =
    LISTS.has(q.type) && LISTS.has(type);
  return {
    ...fresh,
    id: q.id,
    prompt: q.prompt,
    image: q.image,
    clip: q.clip,
    // Means nothing for some types, but it should be there on the way back.
    slow: q.slow,
    seconds: q.seconds,
    double: isScored({ type }) && q.double,
    note: q.note,
    cue: q.cue,
    options: swapsOptions ? q.options : fresh.options,
  };
}

export function newQuiz(): Quiz {
  return {
    id: newId(),
    title: "",
    description: "",
    emoji: "🐚",
    questions: [newQuestion()],
    updatedAt: Date.now(),
  };
}

export function duplicateQuestion(q: Question): Question {
  const ids = new Map(q.options.map((o) => [o.id, newId()]));
  return {
    ...q,
    id: newId(),
    options: q.options.map((o) => ({ ...o, id: ids.get(o.id)! })),
    correct: q.correct.map((c) => ids.get(c)!),
    accepted: [...q.accepted],
  };
}

export function duplicateQuiz(quiz: Quiz, title: string): Quiz {
  return {
    ...quiz,
    id: newId(),
    title,
    questions: quiz.questions.map(duplicateQuestion),
    updatedAt: Date.now(),
  };
}

/** A new quiz from part of a played one. The words are in the language of whoever makes it. */
export function revengeQuiz(played: Quiz, questions: Question[], words: { suffix: string; description: string }): Quiz {
  const title = ` ${words.suffix}`;
  return {
    ...played,
    id: newId(),
    title: `${played.title.slice(0, 80 - title.length).replace(/[\uD800-\uDBFF]$/, "")}${title}`,
    description: words.description,
    questions: questions.map(duplicateQuestion),
    updatedAt: Date.now(),
  };
}

/** The quiz with the answers that were counted as right during a game added to it. Null when it knows them all. */
export function withAccepted(mine: Quiz, played: Quiz): { quiz: Quiz; added: string[] } | null {
  const added: string[] = [];
  const questions = mine.questions.map((q) => {
    const then = played.questions.find((p) => p.id === q.id);
    // Rewritten since: its answers are about something else.
    if (q.type !== "text" || then?.type !== "text" || then.prompt !== q.prompt) return q;
    const known = new Set(q.accepted.map((a) => normalise(a) || a.trim()));
    const fresh = then.accepted.filter((a) => !known.has(normalise(a) || a.trim())).slice(0, Math.max(0, MAX_ACCEPTED - q.accepted.length));
    added.push(...fresh);
    return fresh.length ? { ...q, accepted: [...q.accepted, ...fresh] } : q;
  });
  return added.length ? { quiz: { ...mine, questions }, added } : null;
}

const IMAGE_SOURCE =
  /^(data:image\/(jpeg|png|webp);base64,|https:\/\/[a-z0-9.-]+\.convex\.cloud\/api\/storage\/)/;

/** Our own clips take about 1.8 million characters. */
const CLIP_SOURCE =
  /^(data:audio\/wav;base64,|https:\/\/[a-z0-9.-]+\.convex\.cloud\/api\/storage\/)/;

function parseSpot(raw: any): Spot | undefined {
  const { x, y, r, ratio } = raw ?? {};
  if (![x, y, r, ratio].every(Number.isFinite) || ratio <= 0) return;
  return { ...place(x, y), r: Math.min(MAX_SPOT, Math.max(MIN_SPOT, r)), ratio };
}

const NOT_OURS = "That file is not a quiz from this app.";

/** One quiz, or all of a backup that can be read. Rebuilt from an untrusted JSON file, dropping anything unexpected. */
export function parseQuizFile(json: string, onBad: (title: string) => void = () => {}): Quiz[] {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch (cause) {
    throw new Error(NOT_OURS, { cause });
  }
  const all = Array.isArray(raw) ? raw : [raw];
  const quizzes = all.flatMap((one) => {
    try {
      return [parseQuiz(one)];
    } catch {
      onBad(typeof one?.title === "string" ? one.title.slice(0, 80) : "");
      return [];
    }
  });
  if (quizzes.length === 0) throw new Error(NOT_OURS);
  return quizzes;
}

/** What makes two quizzes the same: all but their ids and dates. */
function content(quiz: Quiz): string {
  const questions = quiz.questions.map(({ id: _, options, correct, ...q }) => {
    const ids = options.map((o) => o.id);
    const rest = Object.entries(q).filter(([, value]) => value !== undefined).sort(([a], [b]) => (a < b ? -1 : 1));
    return [rest, options.map((o) => [o.text, o.image]), correct.map((c) => ids.indexOf(c)).sort((a, b) => a - b)];
  });
  return JSON.stringify([quiz.title, quiz.description, quiz.emoji, questions]);
}

/** Those of a backup, as read by `parseQuizFile`, that are not in the library yet. */
export function notYetIn(library: Quiz[], backup: Quiz[]): Quiz[] {
  const known = new Set(library.map((quiz) => content(parseQuiz(quiz))));
  return backup.filter((quiz) => !known.has(content(quiz)));
}

function parseQuiz(raw: any): Quiz {
  const bad = new Error(NOT_OURS);
  if (!raw || typeof raw.title !== "string" || !Array.isArray(raw.questions))
    throw bad;
  const str = (v: unknown, max: number) =>
    typeof v === "string" ? v.slice(0, max) : "";
  const picture = (v: unknown) => {
    const image = str(v, 600_000);
    return IMAGE_SOURCE.test(image) ? image : undefined;
  };
  const sound = (v: unknown) => (typeof v === "string" && v.length < 2_000_000 && CLIP_SOURCE.test(v) ? v : undefined);
  const types = new Set<QuestionType>(["choice", "boolean", "text", "poll", "estimate", "order", "cloud", "pin", "slide"]);
  const questions = raw.questions.slice(0, MAX_QUESTIONS).map((q: any): Question => {
    if (!q || !types.has(q.type)) throw bad;
    const bare = isTyped(q) || q.type === "slide";
    const ids = new Map<string, string>();
    const options = (Array.isArray(q.options) ? q.options : [])
      .slice(0, MAX_OPTIONS)
      .map((o: any) => {
        const id = newId();
        ids.set(String(o?.id), id);
        return { id, text: str(o?.text, 120), image: picture(o?.image) };
      });
    return {
      id: newId(),
      type: q.type,
      prompt: str(q.prompt, 240),
      image: picture(q.image),
      clip: sound(q.clip),
      slow: q.slow === true || undefined,
      seconds: TIME_CHOICES.includes(q.seconds) ? q.seconds : 20,
      double: q.double === true && isScored(q),
      options: bare ? [] : options,
      correct: bare ? [] : [...new Set<string>((Array.isArray(q.correct) ? q.correct : []).map((c: unknown) => ids.get(String(c))).filter(Boolean))],
      accepted: (Array.isArray(q.accepted) ? q.accepted : [])
        .slice(0, MAX_ACCEPTED)
        .map((a: unknown) => str(a, 80)),
      ...(q.type === "estimate" && {
        target: Number.isFinite(q.target) ? q.target : undefined,
        unit: str(q.unit, 20) || undefined,
      }),
      ...(q.type === "pin" && { spot: parseSpot(q.spot) }),
      note: str(q.note, 240) || undefined,
      cue: str(q.cue, 240) || undefined,
      minutes: q.type === "slide" && BREAKS.includes(q.minutes) ? q.minutes : undefined,
    };
  });
  return {
    id: newId(),
    title: str(raw.title, 80),
    description: str(raw.description, 200),
    emoji: str(raw.emoji, 16) || "🐚",
    questions,
    updatedAt: Date.now(),
  };
}

/** What goes to others: without the notes for whoever hosts. */
export const forOthers = (quiz: Quiz): Quiz => ({ ...quiz, questions: quiz.questions.map(({ cue: _, ...q }) => q) });
