"use client";
/** Reads the big screen aloud with the voices of the device itself: nothing is sent to us or paid for. */
import { useEffect } from "react";
import { correctLabels, currentQuestion, shownOptions } from "./engine";
import { translate, translateMessage, type Language } from "./i18n";
import type { Game, Quiz } from "./types";

/** Small words that nearly every sentence has, and that the other language does not. */
const TELLTALE: Record<Language, Set<string>> = {
  en: new Set("the of and what which who how many where when does did you your to are has was were with from first".split(" ")),
  nl: new Set("de het een van en wat welke welk wie hoe hoeveel waar wanneer je jouw zijn heeft werd met uit eerste niet".split(" ")),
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
  if (q.type === "slide") return game.phase === "reveal" ? [q.prompt, q.note ?? ""].filter(Boolean) : [];
  const inWords = (text: string) => (q.type === "boolean" ? translateMessage(language, text) : text);
  if (game.phase === "ready") return [q.prompt];
  if (game.phase === "question") return shownOptions(q, game.pin).map((o) => inWords(o.text));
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

export function useReader(game: Game, on: boolean, otherwise: Language) {
  const { phase, index } = game;
  const language = languageOf(game.quiz, otherwise);
  // A string, so an answer coming in does not start the reading again.
  const text = on ? spoken(game, language).join("\n") : "";
  useEffect(() => {
    // The options wait until the question has been read; anything else is about something new.
    say(text.split("\n").filter(Boolean), language, on && phase === "question");
  }, [text, phase, index, on, language]);
  useEffect(() => () => say([], "en", false), []);
}
