"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { OfferedLibrary, OtherDevice } from "@/components/OtherDevice";
import { RecentGames, RunningGame } from "@/components/RecentGames";
import { Scene } from "@/components/Scene";
import { ConfirmButton, ErrorText, Logo, useAction } from "@/components/ui";
import { createGame, deleteQuiz, saveQuiz, useQuizzes } from "@/lib/backend";
import { download } from "@/lib/download";
import { quizProblems } from "@/lib/engine";
import { duplicateQuiz, newQuiz, parseQuizFile } from "@/lib/quiz";

export default function Library() {
  const quizzes = useQuizzes();
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);
  const { run, error, busy } = useAction();

  const create = () => run(async () => {
    const quiz = newQuiz();
    await saveQuiz(quiz);
    router.push(`/edit/${quiz.id}`);
  });

  return (
    <main className="mx-auto max-w-5xl px-5 py-6">
      <Scene />
      <header className="flex items-center justify-between"><Logo /><Link href="/" className="btn btn-quiet">Join a game</Link></header>
      <OfferedLibrary />
      <RunningGame />
      <div className="mt-10 mb-6 flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-4xl font-extrabold tracking-tight">Your quizzes</h1>
        <button className="btn" disabled={!quizzes} onClick={() => file.current?.click()}>Import</button>
        <button className="btn btn-main" onClick={create} disabled={busy || !quizzes}>New quiz</button>
        <input
          ref={file} type="file" accept="application/json,.json" hidden aria-label="Import a quiz file"
          onChange={(e) => {
            const picked = e.target.files?.[0];
            e.target.value = "";
            if (picked) run(async () => saveQuiz(parseQuizFile(await picked.text())));
          }}
        />
      </div>
      <ErrorText>{error}</ErrorText>
      {quizzes?.length === 0 && (
        <div className="card py-14 text-center">
          <p className="text-xl font-bold">No quizzes yet</p>
          <p className="mt-1 text-mist">Start with one question. You can add the rest later.</p>
        </div>
      )}
      <ul className="grid gap-4 md:grid-cols-2">
        {quizzes?.map((quiz) => {
          const ready = quizProblems(quiz).length === 0;
          return (
            <li key={quiz.id} className="card flex flex-col gap-4">
              <div className="flex gap-4">
                <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-moss text-3xl" aria-hidden>{quiz.emoji}</span>
                <div className="min-w-0">
                  <h2 className="text-xl font-bold break-words">{quiz.title || "Untitled quiz"}</h2>
                  <p className="text-mist">
                    {quiz.questions.length} {quiz.questions.length === 1 ? "question" : "questions"}
                    {!ready && <span className="text-amber">, not finished yet</span>}
                  </p>
                  {quiz.description && <p className="mt-1 break-words">{quiz.description}</p>}
                </div>
              </div>
              <div className="mt-auto flex flex-wrap gap-2">
                <button
                  className="btn btn-main" disabled={!ready || busy}
                  onClick={() => run(async () => router.push(`/host/${await createGame(quiz.id)}`))}
                >Host</button>
                <Link className="btn" href={`/edit/${quiz.id}`}>Edit</Link>
                <button className="btn btn-quiet" onClick={() => run(() => saveQuiz(duplicateQuiz(quiz)))}>Copy</button>
                <button className="btn btn-quiet" onClick={() => download(`${quiz.title || "quiz"}.json`, JSON.stringify(quiz, null, 2), "application/json")}>Export</button>
                <ConfirmButton className="btn-quiet" confirm="Really delete?" onConfirm={() => run(() => deleteQuiz(quiz.id))}>Delete</ConfirmButton>
              </div>
            </li>
          );
        })}
      </ul>
      <RecentGames />
      <OtherDevice />
    </main>
  );
}
