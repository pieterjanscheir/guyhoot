"use client";
import { useMemo, useState } from "react";
import { ClipPlayer } from "@/components/ClipPlayer";
import { PictureBoard } from "@/components/PictureBoard";
import { Centre } from "@/components/player/Result";
import { correctLabels, isScored, mixed, optionName } from "@/lib/engine";
import { answerText, useLanguage, useT } from "@/lib/i18n";
import { play } from "@/lib/sound";
import type { Question, Quiz } from "@/lib/types";

/** To learn by heart: a card turns over, and one you did not know comes back at the end. */
export function Flashcards({ quiz }: { quiz: Quiz }) {
  const t = useT();
  const all = useMemo(() => quiz.questions.filter(isScored), [quiz]);
  const [pile, setPile] = useState(all);
  /** Goes up with each card, as the same one can follow itself. */
  const [turn, setTurn] = useState(0);
  const [again, setAgain] = useState<ReadonlySet<string>>(new Set());
  const [card, ...rest] = pile;
  const next = (knew: boolean) => {
    play(knew ? "right" : "tick");
    if (!knew) setAgain(new Set([...again, card!.id]));
    setPile(knew ? rest : [...rest, card!]);
    setTurn(turn + 1);
  };
  const start = (questions: Question[]) => {
    setPile(mixed(questions, Math.random));
    setAgain(new Set());
    setTurn(turn + 1);
  };
  if (!card)
    return (
      <Centre>
        <h1 className="text-4xl font-extrabold">{t("You know them all")}</h1>
        <p className="mt-3 text-xl text-mist">{t("{n} of {total} at the first try", { n: all.length - again.size, total: all.length })}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {again.size > 0 && <button className="btn btn-main" onClick={() => start(all.filter((q) => again.has(q.id)))}>{t("Only the hard ones again")}</button>}
          <button className="btn" onClick={() => start(all)}>{t("Start over")}</button>
        </div>
      </Centre>
    );
  return <Card key={turn} question={card} left={pile.length} onNext={next} />;
}

function Card({ question: q, left, onNext }: { question: Question; left: number; onNext: (knew: boolean) => void }) {
  const t = useT();
  const language = useLanguage();
  const [turned, setTurned] = useState(false);
  // In the right order they would be the answer.
  const names = q.options.map((o) => optionName(q, o));
  const options = q.type === "choice" ? names : q.type === "order" ? names.toSorted((a, b) => a.localeCompare(b)) : [];
  return (
    <div className="flex flex-1 flex-col gap-4">
      <p className="text-center text-mist" role="status">{t(left === 1 ? "{n} card to go" : "{n} cards to go", { n: left })}</p>
      <section className="card flex flex-1 animate-pop flex-col items-center justify-center gap-4 text-center">
        <h1 className="max-w-full text-2xl font-bold break-words hyphens-auto">{q.prompt}</h1>
        {q.image && (q.type === "pin"
          ? <PictureBoard src={q.image} spot={turned ? q.spot : undefined} className="max-h-[40dvh]" />
          : <img src={q.image} alt="" className="max-h-[35dvh] rounded-2xl object-contain" />)}
        {q.clip && <ClipPlayer src={q.clip} playing={!turned} className="mx-auto" />}
        {!turned && options.length > 0 && <p className="max-w-full text-lg text-mist break-words">{options.join(" · ")}</p>}
        {turned && (
          <div role="status" className="max-w-full border-t-2 border-moss pt-4">
            {q.type !== "pin" && <p className="text-3xl font-extrabold break-words text-gold">{correctLabels(q).map((text) => answerText(language, q.type, text)).join(q.type === "order" ? " → " : ", ")}</p>}
            {q.options.map((o) => o.image && q.correct.includes(o.id) && <img key={o.id} src={o.image} alt="" className="mx-auto mt-3 max-h-40 rounded-xl object-contain" />)}
            {q.note && <p className="mt-3 text-lg break-words">{q.note}</p>}
          </div>
        )}
      </section>
      {turned ? (
        <div className="grid grid-cols-2 gap-3">
          <button className="btn min-h-14 text-xl" onClick={() => onNext(false)}>{t("Not yet")}</button>
          <button className="btn btn-main min-h-14 text-xl" autoFocus onClick={() => onNext(true)}>{t("Knew it")}</button>
        </div>
      ) : <button className="btn btn-main min-h-14 text-xl" autoFocus onClick={() => setTurned(true)}>{t("Turn over")}</button>}
    </div>
  );
}
