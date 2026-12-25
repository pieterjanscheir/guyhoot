"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AnswerForm } from "@/components/player/AnswerForm";
import { Centre, Result } from "@/components/player/Result";
import { Logo } from "@/components/ui";
import { answer, correctLabels, isScored, playerView, practise, practiseNext } from "@/lib/engine";
import { newPin } from "@/lib/ids";
import { play } from "@/lib/sound";
import type { Game, Question, Quiz } from "@/lib/types";

const fresh = (quiz: Quiz) => practise(quiz, newPin(), Date.now());

/** One person, no host, no clock. The game lives in this tab only and is gone after a refresh. */
export function Practice({ quiz }: { quiz: Quiz }) {
  const [game, setGame] = useState(() => fresh(quiz));
  const view = playerView(game, "me")!;
  const { question, result } = view;
  // The button that led here is gone. Without this, a keyboard or screen reader starts at the top again.
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    if (game.phase !== "reveal" && !main.current!.contains(document.activeElement)) main.current!.focus();
  }, [game.phase, game.index]);
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col px-4 pb-6">
      <header className="flex items-center gap-3 py-3">
        <Logo href="/library" />
        <span className="ml-auto text-mist">{game.phase === "finished" ? "Practice" : `Question ${view.index + 1} of ${view.total}`}</span>
      </header>
      <main ref={main} tabIndex={-1} className="flex flex-1 flex-col outline-none">
        {game.phase === "question" && question && (
          <>
            {game.quiz.questions[game.index]!.image && <img src={game.quiz.questions[game.index]!.image} alt="" className="mx-auto mb-4 max-h-[30vh] rounded-2xl object-contain" />}
            <AnswerForm
              key={question.id} view={view} question={question} solo
              onAnswer={async (input) => {
                const next = answer(game, "me", input, Date.now());
                const { correct } = playerView(next, "me")!.result!;
                if (correct !== null) play(correct ? "right" : "wrong");
                setGame(next);
              }}
            />
          </>
        )}
        {game.phase === "reveal" && (
          <>
            {result ? <Result view={view} result={result} solo /> : <Slide key={game.index} slide={game.quiz.questions[game.index]!} />}
            <button key={game.index} autoFocus aria-describedby="result" className="btn btn-main min-h-14 text-xl" onClick={() => setGame(practiseNext(game, Date.now()))}>{view.index + 1 < view.total ? (result ? "Next question" : "Next") : "See how you did"}</button>
          </>
        )}
        {game.phase === "finished" && <Done game={game} onAgain={(questions) => setGame(fresh({ ...quiz, questions }))} all={quiz.questions} />}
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
    </Centre>
  );
}

function Done({ game, all, onAgain }: { game: Game; all: Question[]; onAgain: (questions: Question[]) => void }) {
  const scored = game.quiz.questions.filter(isScored);
  const missed = scored.filter((q) => !game.answers[q.id]?.me?.correct);
  return (
    <Centre>
      <p className="text-xl text-mist">{scored.length === 0 ? "That was it" : "You got"}</p>
      {scored.length > 0 && <h1 className="text-6xl font-extrabold text-amber">{scored.length - missed.length} of {scored.length}</h1>}
      {missed.length > 0 && (
        <ul className="card mt-6 space-y-3 text-left" aria-label="To look at again">
          {missed.map((q) => (
            <li key={q.id}>
              <p className="font-semibold break-words">{q.prompt}</p>
              <p className="text-mist break-words">{correctLabels(q).join(q.type === "order" ? " → " : ", ")}</p>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {missed.length > 0 && <button className="btn btn-main" onClick={() => onAgain(missed)}>Practise {missed.length === 1 ? "that one" : `those ${missed.length}`} again</button>}
        <button className="btn" onClick={() => onAgain(all)}>Start over</button>
        <Link className="btn btn-quiet" href="/library">Your quizzes</Link>
      </div>
    </Centre>
  );
}
