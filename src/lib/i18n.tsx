"use client";
import { Fragment, useSyncExternalStore } from "react";
import { dutch, dutchMessages, type Text } from "./dutch";
import { device } from "./storage";
import type { QuestionType } from "./types";

export type { Text };
export type Language = "en" | "nl";
export type Translate = (text: Text, values?: Record<string, string | number>) => string;

const KEY = "guyhoot:language";
const listeners = new Set<() => void>();

/** What someone chose, else the first language of their browser that is here. */
export function pickLanguage(chosen: string | null, wanted: readonly string[]): Language {
  if (chosen === "en" || chosen === "nl") return chosen;
  return wanted.map((l) => l.slice(0, 2).toLowerCase()).find((l) => l === "en" || l === "nl") as Language | undefined ?? "en";
}

/** In the browser only. */
export const currentLanguage = (): Language => pickLanguage(device.getItem(KEY), navigator.languages);

export function useLanguage(): Language {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      window.addEventListener("storage", l);
      return () => {
        listeners.delete(l);
        window.removeEventListener("storage", l);
      };
    },
    currentLanguage,
    () => "en",
  );
}

export function chooseLanguage(language: Language) {
  device.setItem(KEY, language);
  listeners.forEach((l) => l());
}

export function translate(language: Language, text: Text, values: Record<string, string | number> = {}): string {
  return (language === "nl" ? dutch[text] : text).replace(/\{(\w+)\}/g, (_, name: string) => apart(String(values[name])));
}

/** Arabic or Hebrew in the middle of our sentence, with invisible signs around it, or its full stop jumps to the wrong side. */
const apart = (value: string) => (/[\u0590-\u08ff]/.test(value) ? `\u2068${value}\u2069` : value);

const HOLE = /\{(\w+)\}/;

/** For texts that come from the rules or the server. Unknown ones stay as they are. */
export function translateMessage(language: Language, message: string): string {
  if (language === "en") return message;
  if (Object.hasOwn(dutchMessages, message)) return dutchMessages[message]!;
  for (const [en, nl] of Object.entries(dutchMessages)) {
    if (!HOLE.test(en)) continue;
    const parts = en.split(HOLE);
    const pattern = parts.map((part, i) => (i % 2 ? (part === "n" ? "(\\d+)" : "(.*)") : part.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&"))).join("");
    const found = new RegExp(`^${pattern}$`, "s").exec(message);
    if (!found) continue;
    const names = parts.filter((_, i) => i % 2);
    return nl.replace(new RegExp(HOLE, "g"), (_, name: string) => {
      const value = found[names.indexOf(name) + 1]!;
      return name === "message" ? translateMessage(language, value) : /^s\d?$/.test(name) ? value.replace(".", ",") : value;
    });
  }
  return message;
}

export function useT(): Translate {
  const language = useLanguage();
  return (text, values) => translate(language, text, values);
}

export function useMessage(): (message: string) => string {
  const language = useLanguage();
  return (message) => translateMessage(language, message);
}

/** An answer as the rules write it, in the words of the reader: Juist, 3,5 km. */
export function answerText(language: Language, type: QuestionType, text: string): string {
  if (type === "boolean") return translateMessage(language, text);
  return type === "estimate" && language === "nl" ? text.replace(/^(-?[\d\u202f]+)\.(?=\d)/, "$1,") : text;
}

export function useAnswerText(type: QuestionType): (text: string) => string {
  const language = useLanguage();
  return (text) => answerText(language, type, text);
}

/** A sentence with something else than plain text in it: `<T text="Game {pin}" pin={<b>1</b>} />`. */
export function T({ text, ...values }: { text: Text } & Record<string, React.ReactNode>) {
  const language = useLanguage();
  const parts = (language === "nl" ? dutch[text] : text).split(/\{(\w+)\}/);
  // By name, so what stands in it stays open when another sentence takes over.
  return parts.map((part, i) => <Fragment key={i % 2 ? part : i}>{i % 2 ? values[part] : part}</Fragment>);
}

export function ordinal(n: number, language: Language): string {
  if (language === "nl") return `${n}e`;
  const teen = n % 100 >= 11 && n % 100 <= 13;
  return `${n}${teen ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
}
