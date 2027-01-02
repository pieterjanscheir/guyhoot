"use client";
import { useReview } from "@/lib/backend";
import { PictureBoard } from "@/components/PictureBoard";
import { answerText, useLanguage, useMessage, useT } from "@/lib/i18n";
import { readPlace } from "@/lib/spot";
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
            {/* An older server does not send these. */}
            {line.pictures && line.pictures.length > 0 && <div className="mt-2 flex flex-wrap gap-3">{line.pictures.map((src) => <img key={src} src={src} alt="" loading="lazy" className="max-h-32 max-w-[45%] rounded-xl object-contain" />)}</div>}
            {line.place && <div className="mt-2"><PictureBoard src={line.place.image} spot={line.place.spot} picked={readPlace(line.tapped ?? "")} className="max-h-[40dvh]" /></div>}
          </li>
        ))}
      </ul>
    </details>
  );
}
