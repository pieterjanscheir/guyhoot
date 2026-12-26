"use client";
import { useEffect, useMemo, useState } from "react";
import { ClipPlayer } from "@/components/ClipPlayer";
import { PictureBoard } from "@/components/PictureBoard";
import { Centre } from "@/components/player/Result";
import { focusQuietly } from "@/components/ui";
import { correctLabels, isScored, mixed, optionName } from "@/lib/engine";
import { answerText, useLanguage, useT } from "@/lib/i18n";
import { play } from "@/lib/sound";
import type { Question, Quiz } from "@/lib/types";

/** Ids: of the cards that are left, of those that came back, of all in this round, and of all there were. */
type Progress = { pile: string[]; again: string[]; round: string[]; seen: string[] };

/** What this tab had left of a quiz, for after a reload or a look at the questions. */
function kept(key: string, all: Question[]): Progress | null {
  try {
    const { pile, again, round, seen } = JSON.parse(sessionStorage.getItem(key)!) as Progress;
    const known = (id: string) => all.some((q) => q.id === id);
    const added = all.map((q) => q.id).filter((id) => !seen.includes(id));
    return { pile: [...pile.filter(known), ...added], again: again.filter(known), round: [...round.filter(known), ...added], seen: [...seen, ...added] };
  } catch {
    return null;
  }
}

/** To learn by heart: a card turns over, and one you did not know comes back at the end. */
export function Flashcards({ quiz }: { quiz: Quiz }) {
  const t = useT();
  const all = useMemo(() => quiz.questions.filter(isScored), [quiz]);
  const key = `guyhoot:cards:${quiz.id}`;
  const [progress, setProgress] = useState<Progress>(() => {
    const ids = all.map((q) => q.id);
    return kept(key, all) ?? { pile: ids, again: [], round: ids, seen: ids };
  });
  const { pile, again, round } = progress;
  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(progress));
    } catch { /* Then a reload starts over. */ }
  }, [key, progress]);
  /** Goes up with each card, as the same one can follow itself. */
  const [turn, setTurn] = useState(0);
  const card = all.find((q) => q.id === pile[0]);
  const next = (knew: boolean) => {
    play(knew ? "right" : "tick");
    const [id, ...rest] = pile as [string, ...string[]];
    setProgress(knew ? { ...progress, pile: rest } : { ...progress, pile: [...rest, id], again: [...new Set([...again, id])] });
    setTurn(turn + 1);
    window.scrollTo(0, 0);
  };
  const start = (ids: string[]) => {
    setProgress({ ...progress, pile: mixed(ids, Math.random), again: [], round: ids });
    setTurn(turn + 1);
  };
  if (!card)
    return (
      <Centre>
        <h1 ref={focusQuietly} tabIndex={-1} className="text-4xl font-extrabold outline-none">{t("You know them all")}</h1>
        <p className="mt-3 text-xl text-mist">{t("{n} of {total} at the first try", { n: round.length - again.length, total: round.length })}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {again.length > 0 && <button className="btn btn-main" onClick={() => start(again)}>{t("Only the hard ones again")}</button>}
          <button className="btn" onClick={() => start(all.map((q) => q.id))}>{t("Start over")}</button>
        </div>
      </Centre>
    );
  return <Card key={turn} question={card} left={pile.length} onNext={next} />;
}

/** In another order than the right one, which is the answer. */
function jumbled<T>(list: T[]): T[] {
  const other = mixed(list, Math.random);
  return other.every((one, i) => one === list[i]) ? [...list.slice(1), ...list.slice(0, 1)] : other;
}

function Card({ question: q, left, onNext }: { question: Question; left: number; onNext: (knew: boolean) => void }) {
  const t = useT();
  const language = useLanguage();
  const [turned, setTurned] = useState(false);
  // The second tap of a double one would land on what comes in its place.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), 400);
    return () => clearTimeout(timer);
  }, [turned]);
  const [options] = useState(() => (q.type === "choice" ? q.options : q.type === "order" ? jumbled(q.options) : []));
  const button = (label: string, act: () => void, main: boolean) => (
    <button
      ref={main ? focusQuietly : undefined} aria-describedby="card" aria-disabled={!ready}
      className={`btn min-h-14 flex-1 text-xl ${main ? "btn-main" : ""}`} onClick={() => { if (ready) act(); }}
    >{label}</button>
  );
  return (
    <div className="flex flex-1 flex-col gap-4">
      <p className="text-center text-mist" role="status">{t(left === 1 ? "{n} card to go" : "{n} cards to go", { n: left })}</p>
      <section id="card" className="card flex flex-1 animate-pop flex-col items-center justify-center gap-4 text-center">
        <h1 className="max-w-full text-2xl font-bold break-words hyphens-auto">{q.prompt}</h1>
        {q.image && (q.type === "pin"
          ? <PictureBoard src={q.image} spot={turned ? q.spot : undefined} className="max-h-[40dvh]" />
          : <img src={q.image} alt="" className="max-h-[35dvh] rounded-2xl object-contain" />)}
        {q.clip && <ClipPlayer src={q.clip} playing={!turned} className="mx-auto" />}
        {!turned && options.length > 0 && (
          <ul className="flex max-w-full flex-wrap justify-center gap-x-5 gap-y-2 text-lg text-mist">
            {options.map((o) => (
              <li key={o.id} className="max-w-full break-words">
                {o.image && <img src={o.image} alt={o.text ? "" : optionName(q, o)} className="mx-auto h-24 rounded-xl object-contain" />}
                {o.text}
              </li>
            ))}
          </ul>
        )}
        {turned && (
          <div className="max-w-full border-t-2 border-moss pt-4">
            {q.type !== "pin" && <p className="text-3xl font-extrabold break-words text-gold">{correctLabels(q).map((text) => answerText(language, q.type, text)).join(q.type === "order" ? " → " : ", ")}</p>}
            {q.options.map((o) => o.image && q.correct.includes(o.id) && <img key={o.id} src={o.image} alt="" className="mx-auto mt-3 max-h-40 rounded-xl object-contain" />)}
            {q.note && <p className="mt-3 text-lg break-words">{q.note}</p>}
          </div>
        )}
      </section>
      <div className="sticky bottom-0 -mx-4 flex gap-3 bg-night px-4 py-2">
        {turned
          ? <>{button(t("Not yet"), () => onNext(false), false)}{button(t("Knew it"), () => onNext(true), true)}</>
          : button(t("Turn over"), () => { setTurned(true); setReady(false); }, true)}
      </div>
    </div>
  );
}
