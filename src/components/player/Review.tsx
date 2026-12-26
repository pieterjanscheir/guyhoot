"use client";
import { useReview } from "@/lib/backend";
import { answerText, useLanguage, useMessage, useT } from "@/lib/i18n";
import type { ReviewLine } from "@/lib/types";

/** What this player had wrong, for afterwards. */
export function Review({ pin, playerId }: { pin: string; playerId: string }) {
  const t = useT();
  const message = useMessage();
  const language = useLanguage();
  const missed = useReview(pin, playerId)?.filter((line) => !line.correct) ?? [];
  if (missed.length === 0) return null;
  /** Everything else is written by the host or by the player. */
  const say = (line: ReviewLine, text: string) => (line.type === "pin" ? message(text) : answerText(language, line.type, text));
  return (
    <details className="card mt-6 w-full text-left">
      <summary className="text-lg font-bold">{t(missed.length === 1 ? "The one you missed" : "The {n} you missed", { n: missed.length })}</summary>
      <ul className="mt-3 space-y-3">
        {missed.map((line, i) => (
          <li key={i}>
            <p className="font-semibold break-words">{line.prompt}</p>
            {line.answers.length > 0 && <p className="break-words text-yes">{t(line.type === "order" ? "Right order" : "Right answer")}: {line.answers.map((a) => say(line, a)).join(line.type === "order" ? " → " : ", ")}</p>}
            <p className="break-words text-mist">{line.given === null ? t("You gave no answer") : t("You said: {answer}", { answer: say(line, line.given) })}</p>
          </li>
        ))}
      </ul>
    </details>
  );
}
