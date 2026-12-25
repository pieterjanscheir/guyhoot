/** Reads the big screen aloud with the voices of the device itself: nothing is sent to us or paid for. */
import { correctLabels, currentQuestion, optionName, shownOptions } from "./engine";
import { translate, translateMessage, type Language } from "./i18n";
import type { Game, Quiz } from "./types";

/** Small words that nearly every sentence has, and that the other language does not. */
const TELLTALE: Record<Language, Set<string>> = {
  en: new Set("the and what which who how many where when does did you your are has were with from first".split(" ")),
  nl: new Set("de het een van en wat welke welk wie hoe hoeveel waar wanneer je jouw zijn heeft werd uit eerste niet".split(" ")),
};

/** The language a quiz is written in, which need not be that of the buttons. */
export function languageOf(quiz: Pick<Quiz, "title" | "questions">, otherwise: Language): Language {
  const words = [quiz.title, ...quiz.questions.map((q) => q.prompt)].join(" ").toLowerCase().match(/\p{L}+/gu) ?? [];
  const score = (language: Language) => words.filter((w) => TELLTALE[language].has(w)).length;
  const lead = score("nl") - score("en");
  return lead === 0 ? otherwise : lead > 0 ? "nl" : "en";
}

/** What to read when a game comes to this point. Never more than the screen shows. */
export function spoken(game: Game, language: Language): string[] {
  const q = currentQuestion(game);
  if (!q) return [];
  // The voice would talk through the music.
  if (q.clip && (q.type === "slide" || game.phase === "question")) return [];
  if (q.type === "slide") return game.phase === "reveal" ? [q.prompt, q.note ?? ""].filter(Boolean) : [];
  const inWords = (text: string) => (q.type === "boolean" ? translateMessage(language, text) : text.replace(/^🖼️ (\d)$/, (_, n: string) => translate(language, "Picture {n}", { n })));
  if (game.phase === "ready") return [q.prompt];
  if (game.phase === "question") return shownOptions(q, game.pin).map((o) => inWords(optionName(q, o)));
  if (game.phase !== "reveal") return [];
  const right = correctLabels(q).map(inWords);
  return [right.length > 0 ? `${translate(language, "Right answer")}: ${right.join(", ")}` : "", q.note ?? ""].filter(Boolean);
}

type Voice = Pick<SpeechSynthesisVoice, "lang" | "default">;

/** The voice the owner of the device chose if it knows the language, else a Belgian one for Dutch, else any. */
export function pickVoice<V extends Voice>(voices: V[], language: Language): V | undefined {
  const tag = (v: V) => v.lang.toLowerCase().replace("_", "-"); // Android writes nl_BE.
  const able = voices.filter((v) => tag(v).split("-")[0] === language);
  return able.find((v) => v.default) ?? able.find((v) => tag(v) === "nl-be") ?? able[0];
}

export const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;

/** Says every line. `after` waits for what is still being said; otherwise that stops at once. */
export function say(lines: string[], language: Language, after: boolean) {
  if (!canSpeak()) return;
  if (!after) speechSynthesis.cancel();
  for (const line of lines) {
    const utterance = new SpeechSynthesisUtterance(line);
    utterance.lang = language === "nl" ? "nl-BE" : "en-GB";
    utterance.voice = pickVoice(speechSynthesis.getVoices(), language) ?? null;
    speechSynthesis.speak(utterance);
  }
}

/** For the tap that switches it on: the host hears at once which voice it is and how loud. */
export function announce(game: Game, otherwise: Language) {
  const language = languageOf(game.quiz, otherwise);
  say([translate(language, "Reading aloud")], language, false);
}
