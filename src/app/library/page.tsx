"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { NewVersion } from "@/components/NewVersion";
import { OfferedLibrary, OtherDevice } from "@/components/OtherDevice";
import { RecentGames, RunningGame } from "@/components/RecentGames";
import { ShareQuiz } from "@/components/ShareQuiz";
import { Scene } from "@/components/Scene";
import { ConfirmButton, ErrorText, Logo, useAction } from "@/components/ui";
import { createGame, deleteQuiz, saveQuiz, useQuizzes, useSharedIds } from "@/lib/backend";
import { download } from "@/lib/download";
import { normalise, quizProblems } from "@/lib/engine";
import { readyMadeQuizzes } from "@/lib/samples";
import { duplicateQuiz, newQuiz, parseQuizFile } from "@/lib/quiz";

export default function Library() {
  const quizzes = useQuizzes();
  const shared = useSharedIds();
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);
  const { run, error, busy } = useAction();

  const [search, setSearch] = useState("");
  const wanted = normalise(search);
  const found = quizzes?.filter((q) => normalise(`${q.title} ${q.description}`).includes(wanted));

  const missing = quizzes ? readyMadeQuizzes.filter((r) => !quizzes.some((q) => q.id === r.id)) : [];

  const create = () => run(async () => {
    const quiz = newQuiz();
    await saveQuiz(quiz);
    router.push(`/edit/${quiz.id}`);
  });

  return (
    <main className="mx-auto max-w-5xl px-5 py-6">
      <Scene />
      <NewVersion />
      <header className="flex items-center justify-between"><Logo /><Link href="/" className="btn btn-quiet">Join a game</Link></header>
      <OfferedLibrary />
      <RunningGame />
      <div className="mt-10 mb-6 flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-4xl font-extrabold tracking-tight">Your quizzes</h1>
        <button className="btn" disabled={busy || !quizzes} onClick={() => file.current?.click()}>Import</button>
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
      {quizzes && (quizzes.length > 6 || search) && (
        <input className="field mb-4" type="search" aria-label="Search your quizzes" placeholder="Search your quizzes" value={search} onChange={(e) => setSearch(e.target.value)} />
      )}
      {quizzes && quizzes.length > 0 && found?.length === 0 && <p className="text-mist" role="status">No quiz with “{search}”.</p>}
      <ul className="grid gap-4 md:grid-cols-2">
        {found?.map((quiz) => {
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
                {ready && <Link className="btn btn-quiet" href={`/practice/${quiz.id}`}>Practise</Link>}
                <button className="btn btn-quiet" disabled={busy} onClick={() => run(() => saveQuiz(duplicateQuiz(quiz)))}>Copy</button>
                {(ready || shared.includes(quiz.id)) && <ShareQuiz quiz={quiz} shared={shared.includes(quiz.id)} />}
                <button className="btn btn-quiet" onClick={() => download(`${quiz.title || "quiz"}.json`, JSON.stringify(quiz, null, 2), "application/json")}>Export</button>
                <ConfirmButton className="btn-quiet" disabled={busy} confirm="Really delete?" onConfirm={() => run(() => deleteQuiz(quiz.id))}>Delete</ConfirmButton>
              </div>
            </li>
          );
        })}
      </ul>
      {missing.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 text-2xl font-bold">Ready-made quizzes</h2>
          <ul className="space-y-2">
            {missing.map((quiz) => (
              <li key={quiz.id} className="flex items-center gap-4 rounded-xl bg-pine px-4 py-3">
                <span className="text-2xl" aria-hidden>{quiz.emoji}</span>
                <span className="min-w-0 flex-1"><span className="block font-bold">{quiz.title}</span><span className="text-mist">{quiz.questions.length} questions. {quiz.description}</span></span>
                <button className="btn shrink-0" aria-label={`Add ${quiz.title}`} disabled={busy} onClick={() => run(() => saveQuiz(quiz, quiz.updatedAt))}>Add</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <RecentGames />
      <OtherDevice />
    </main>
  );
}
