"use client";
import { useMessage, useT } from "@/lib/i18n";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AnswerForm } from "@/components/player/AnswerForm";
import { Centre, Result } from "@/components/player/Result";
import { ClipPlayer } from "./Clip";
import { PictureBoard } from "@/components/PictureBoard";
import { AddScore } from "@/components/Scores";
import { SlowPicture } from "@/components/SlowPicture";
import { Logo } from "@/components/ui";
import { serverNow } from "@/lib/backend";
import { answer, correctLabels, isScored, playerView, practise, practiseNext } from "@/lib/engine";
import { newPin } from "@/lib/ids";
import { readPlace } from "@/lib/spot";
import { play } from "@/lib/sound";
import type { Game, Question, Quiz } from "@/lib/types";

const fresh = (quiz: Quiz) => practise(quiz, newPin(), serverNow());

/** One person, no host, no clock. The game lives in this tab only and is gone after a refresh. */
export function Practice({ quiz, share }: { quiz: Quiz; share?: string }) {
  const t = useT();
  const [game, setGame] = useState(() => fresh(quiz));
  const view = playerView(game, "me")!;
  const { question, result } = view;
  const { clip, image, slow, spot, type } = game.quiz.questions[Math.min(game.index, view.total - 1)]!;
  // The button that led here is gone. Without this, a keyboard or screen reader starts at the top again.
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    if (game.phase !== "reveal" && !main.current!.contains(document.activeElement)) main.current!.focus();
  }, [game.phase, game.index]);
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col px-4 pb-6">
      <header className="flex items-center gap-3 py-3">
        <Logo href="/library" />
        <span className="ml-auto text-mist">{game.phase === "finished" ? t("Practice") : t("Question {n} of {total}", { n: view.index + 1, total: view.total })}</span>
      </header>
      <main ref={main} tabIndex={-1} className="flex flex-1 flex-col outline-none">
        {game.phase === "question" && question && (
          <>
            {clip && <ClipPlayer key={question.id} src={clip} playing className="mx-auto mb-4" />}
            {image && type !== "pin" && (slow
              ? <div className="mb-4"><SlowPicture key={question.id} src={image} startedAt={game.phaseStartedAt} seconds={question.seconds} clear={false} className="max-h-[30vh]" /></div>
              : <img src={image} alt="" className="mx-auto mb-4 max-h-[30vh] rounded-2xl object-contain" />)}
            <AnswerForm
              key={question.id} view={view} question={question} solo
              onAnswer={async (input) => {
                const next = answer(game, "me", input, serverNow());
                const { correct } = playerView(next, "me")!.result!;
                if (correct !== null) play(correct ? "right" : "wrong");
                setGame(next);
              }}
            />
          </>
        )}
        {game.phase === "reveal" && (
          <>
            {result ? <><Result view={view} result={result} solo />{spot && <div className="mb-6"><PictureBoard src={image!} spot={spot} picked={readPlace(view.myAnswer!.text)} className="max-h-[40dvh]" /></div>}</> : <Slide key={game.index} slide={game.quiz.questions[game.index]!} />}
            <button key={game.index} autoFocus aria-describedby="result" className="btn btn-main min-h-14 text-xl" onClick={() => setGame(practiseNext(game, serverNow()))}>{view.index + 1 < view.total ? (result ? t("Next question") : t("Next")) : t("See how you did")}</button>
          </>
        )}
        {game.phase === "finished" && <Done game={game} share={game.quiz.questions.length === quiz.questions.length ? share : undefined} onAgain={(questions) => setGame(fresh({ ...quiz, questions }))} all={quiz.questions} />}
      </main>
    </div>
  );
}

function Slide({ slide }: { slide: Question }) {
  return (
    <Centre>
      {slide.image && <img src={slide.image} alt="" className="mx-auto mb-6 max-h-[45vh] rounded-2xl object-contain" />}
      <h1 id="result" className="text-3xl font-bold break-words">{slide.prompt}</h1>
      {slide.note && <p className="mt-4 text-lg break-words">{slide.note}</p>}
      {slide.clip && <ClipPlayer src={slide.clip} playing className="mx-auto mt-6" />}
    </Centre>
  );
}

/** `share` when the score may go on the list of a shared quiz. */
function Done({ game, share, all, onAgain }: { game: Game; share?: string; all: Question[]; onAgain: (questions: Question[]) => void }) {
  const t = useT();
  const message = useMessage();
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
              <p className="text-mist break-words">{(q.type === "boolean" ? correctLabels(q).map(message) : correctLabels(q)).join(q.type === "order" ? " → " : ", ")}</p>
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
