"use client";
import { answerText, useLanguage, useT } from "@/lib/i18n";
import { Flashcards } from "@/components/Flashcards";
import { PictureBoard } from "@/components/PictureBoard";
import { readPlace } from "@/lib/spot";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AnswerForm } from "@/components/player/AnswerForm";
import { Centre, Result } from "@/components/player/Result";
import { AddScore } from "@/components/Scores";
import { Slide } from "@/components/player/Slide";
import { focusQuietly, Logo } from "@/components/ui";
import { serverNow } from "@/lib/backend";
import { answer, correctLabels, isScored, playerView, practise, practiseNext } from "@/lib/engine";
import { newPin } from "@/lib/ids";
import { play } from "@/lib/sound";
import type { Game, Question, Quiz } from "@/lib/types";

/** Which quiz is open as cards in this tab, for after a reload. */
const CARDS = "guyhoot:cards";
const readTab = (key: string) => {
  try { return sessionStorage.getItem(key); } catch { return null; }
};
const writeTab = (key: string, value: string) => {
  try { sessionStorage.setItem(key, value); } catch { /* Then a reload shows the questions. */ }
};

const fresh = (quiz: Quiz) => practise(quiz, newPin(), serverNow());

/** One person, no host, no clock. The game lives in this tab only and is gone after a refresh. */
export function Practice({ quiz, share }: { quiz: Quiz; share?: string }) {
  const t = useT();
  const [game, setGame] = useState(() => fresh(quiz));
  const [cards, setCards] = useState(() => readTab(CARDS) === quiz.id);
  const show = (on: boolean) => {
    setCards(on);
    writeTab(CARDS, on ? quiz.id : "");
  };
  const view = playerView(game, "me")!;
  const { question, result } = view;
  // The button that led here is gone. Without this, a keyboard or screen reader starts at the top again.
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    if (game.phase !== "reveal" && !main.current!.contains(document.activeElement)) main.current!.focus();
    if (game.phase !== "reveal") window.scrollTo(0, 0);
  }, [game.phase, game.index]);
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col px-4 pb-6">
      <header className="flex flex-wrap items-center gap-x-3 py-3">
        <Logo href="/library" />
        <span className="ml-auto text-mist">{cards ? null : game.phase === "finished" ? t("Practice") : view.number && t("Question {n} of {total}", view.number)}</span>
        {quiz.questions.some(isScored) && <button className="btn btn-quiet" onClick={() => show(!cards)}>{cards ? t("Questions") : t("Flashcards")}</button>}
      </header>
      <main ref={main} tabIndex={-1} className="flex flex-1 flex-col outline-none">
        {cards && <Flashcards quiz={quiz} />}
        {!cards && game.phase === "question" && question && (
          <AnswerForm
            key={question.id} view={view} question={question} solo
            onAnswer={async (input) => {
              const next = answer(game, "me", input, serverNow());
              const { correct } = playerView(next, "me")!.result!;
              if (correct !== null) play(correct ? "right" : "wrong");
              setGame(next);
            }}
          />
        )}
        {!cards && game.phase === "reveal" && (
          <>
            {result ? <Result view={view} result={result} solo /> : <Slide key={game.index} slide={game.quiz.questions[game.index]!} />}
            <button key={game.index} ref={focusQuietly} aria-describedby="result right-answer" className="btn btn-main sticky bottom-3 min-h-14 text-xl shadow-md" onClick={() => setGame(practiseNext(game, serverNow()))}>{view.index + 1 < view.total ? (result ? t("Next question") : t("Next")) : t("See how you did")}</button>
          </>
        )}
        {!cards && game.phase === "finished" && <Done game={game} share={game.quiz.questions.length === quiz.questions.length ? share : undefined} onAgain={(questions) => setGame(fresh({ ...quiz, questions }))} all={quiz.questions} />}
      </main>
    </div>
  );
}

/** `share` when the score may go on the list of a shared quiz. */
function Done({ game, share, all, onAgain }: { game: Game; share?: string; all: Question[]; onAgain: (questions: Question[]) => void }) {
  const t = useT();
  const language = useLanguage();
  const scored = game.quiz.questions.filter(isScored);
  const missed = scored.filter((q) => !game.answers[q.id]?.me?.correct);
  return (
    <Centre>
      <p className="text-xl text-mist">{scored.length === 0 ? t("That was it") : t("You got")}</p>
      {scored.length > 0 && <h1 className="text-6xl font-extrabold text-gold">{t("{n} of {total}", { n: scored.length - missed.length, total: scored.length })}</h1>}
      {share && scored.length > 0 && <AddScore share={share} right={scored.length - missed.length} total={scored.length} />}
      {missed.length > 0 && (
        <ul className="card mt-6 space-y-3 text-left" aria-label={t("To look at again")}>
          {missed.map((q) => (
            <li key={q.id}>
              <p className="font-semibold break-words">{q.prompt}</p>
              <p className="text-mist break-words">{correctLabels(q).map((text) => answerText(language, q.type, text)).join(q.type === "order" ? " → " : ", ")}</p>
              {q.type === "pin" && <div className="mt-2"><PictureBoard src={q.image!} spot={q.spot} picked={readPlace(game.answers[q.id]?.me?.text ?? "")} className="max-h-[40dvh]" /></div>}
              {q.type === "choice" && q.options.some((o) => o.image && q.correct.includes(o.id)) && (
                <div className="mt-2 flex flex-wrap gap-3">{q.options.map((o) => o.image && q.correct.includes(o.id) && <img key={o.id} src={o.image} alt="" className="max-h-32 max-w-[45%] rounded-xl object-contain" />)}</div>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {missed.length > 0 && <button className="btn btn-main" onClick={() => onAgain(missed)}>{missed.length === 1 ? t("Practise that one again") : t("Practise those {n} again", { n: missed.length })}</button>}
        <button className="btn" onClick={() => onAgain(all)}>{t("Start over")}</button>
        <Link className="btn btn-quiet" href="/library">{t("Your quizzes")}</Link>
      </div>
    </Centre>
  );
}
