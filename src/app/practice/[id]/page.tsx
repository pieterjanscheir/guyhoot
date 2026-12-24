"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { AnswerForm } from "@/components/player/AnswerForm";
import { Centre, Result } from "@/components/player/Result";
import { Logo, Notice } from "@/components/ui";
import { useQuiz } from "@/lib/backend";
import { answer, correctLabels, isScored, playerView, practise, practiseNext, quizProblems } from "@/lib/engine";
import { newPin } from "@/lib/ids";
import { play } from "@/lib/sound";
import type { Game, Question, Quiz } from "@/lib/types";

/** One person, no host, no clock. The game lives in this tab only and is gone after a refresh. */
export default function PracticePage() {
  const { id } = useParams<{ id: string }>();
  const quiz = useQuiz(id);
  if (quiz === undefined) return null;
  if (quiz === null || quizProblems(quiz).length > 0)
    return <Notice title={quiz ? "This quiz is not finished yet" : "This quiz is gone"}><Link className="btn btn-main" href="/library">Back to your quizzes</Link></Notice>;
  return <Practice quiz={quiz} />;
}

const fresh = (quiz: Quiz) => practise(quiz, newPin(), Date.now());

function Practice({ quiz }: { quiz: Quiz }) {
  const [game, setGame] = useState(() => fresh(quiz));
  const view = playerView(game, "me")!;
  const { question, result } = view;
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col px-4 pb-6">
      <header className="flex items-center gap-3 py-3">
        <Logo href="/library" />
        <span className="ml-auto text-mist">{game.phase === "finished" ? "Practice" : `Question ${view.index + 1} of ${view.total}`}</span>
      </header>
      <main className="flex flex-1 flex-col">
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
        {game.phase === "reveal" && result && (
          <>
            <Result view={view} result={result} solo />
            <button autoFocus className="btn btn-main min-h-14 text-xl" onClick={() => setGame(practiseNext(game, Date.now()))}>{view.index + 1 < view.total ? "Next question" : "See how you did"}</button>
          </>
        )}
        {game.phase === "finished" && <Done game={game} onAgain={(questions) => setGame(fresh({ ...quiz, questions }))} all={quiz.questions} />}
      </main>
    </div>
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
