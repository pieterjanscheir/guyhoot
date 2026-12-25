"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { Practice } from "@/components/Practice";
import { Scene } from "@/components/Scene";
import { ErrorText, Logo, Notice, useAction } from "@/components/ui";
import { adoptQuiz, useSharedQuiz } from "@/lib/backend";
import { quizProblems } from "@/lib/engine";
import { duplicateQuiz } from "@/lib/quiz";
import type { Quiz } from "@/lib/types";

/** Where a shared link leads: take a copy, or try it first. */
export default function SharedQuiz() {
  const { share } = useParams<{ share: string }>();
  const quiz = useSharedQuiz(share);
  const router = useRouter();
  const { run, error, busy } = useAction();
  /** A copy, so practising goes on when the owner stops sharing. */
  const [practising, setPractising] = useState<Quiz | null>(null);
  if (practising) return <Practice quiz={practising} />;
  if (quiz === undefined) return null;
  if (quiz === null)
    return <Notice title="This quiz is not shared any more"><Link className="btn btn-main" href="/">To the front page</Link></Notice>;
  const add = () => run(async () => {
    await adoptQuiz(duplicateQuiz(quiz, quiz.title));
    router.push("/library");
  });
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col px-5 py-6">
      <Scene />
      <Logo />
      <main className="card my-auto text-center">
        <p className="text-6xl" aria-hidden>{quiz.emoji}</p>
        <h1 className="mt-4 text-3xl font-extrabold break-words">{quiz.title || "Untitled quiz"}</h1>
        {quiz.description && <p className="mt-2 text-lg break-words">{quiz.description}</p>}
        <p className="mt-2 text-mist">{quiz.questions.length} {quiz.questions.length === 1 ? "question" : "questions"}, shared with you</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button className="btn btn-main" disabled={busy} onClick={add}>Add to my quizzes</button>
          {quizProblems(quiz).length === 0 && <button className="btn" disabled={busy} onClick={() => setPractising(quiz)}>Practise alone</button>}
        </div>
        <ErrorText>{error}</ErrorText>
        <p className="mt-4 text-sm text-mist">You get your own copy to host and change.</p>
      </main>
    </div>
  );
}
