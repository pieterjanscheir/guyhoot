"use client";
import { useT } from "@/lib/i18n";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { Deadline } from "@/components/Deadline";
import { forgetResult, Practice } from "@/components/Practice";
import { Scene } from "@/components/Scene";
import { Scores } from "@/components/Scores";
import { ErrorText, Logo, Notice, opened, useAction } from "@/components/ui";
import { adoptQuiz, useSharedQuiz } from "@/lib/backend";
import { asking, quizProblems } from "@/lib/engine";
import { duplicateQuiz } from "@/lib/quiz";
import type { Quiz } from "@/lib/types";

/** In the address, so Back leads out of the questions and a reload stays in them. */
const PLAYING = "#practise";
const watchHash = (changed: () => void) => {
  window.addEventListener("hashchange", changed);
  return () => window.removeEventListener("hashchange", changed);
};
function begin() {
  // With what Next keeps there; without it the Back button breaks.
  history.pushState(history.state, "", PLAYING);
  window.dispatchEvent(new Event("hashchange"));
}

/** Where a shared link leads: take a copy, or try it first. */
export default function SharedQuiz() {
  const t = useT();
  const { share } = useParams<{ share: string }>();
  const quiz = useSharedQuiz(share);
  const router = useRouter();
  const { run, error, busy } = useAction();
  /** A copy, so practising goes on when the owner stops sharing. */
  const [practising, setPractising] = useState<Quiz | null>(null);
  const playing = useSyncExternalStore(watchHash, () => location.hash === PLAYING, () => false);
  if (playing && !practising && quiz && quizProblems(quiz).length === 0) setPractising(quiz);
  if (playing && practising) return <Practice quiz={practising} share={share} />;
  if (quiz === undefined) return null;
  if (quiz === null)
    return <Notice title={t("This quiz is not shared any more")}><Link className="btn btn-main" href="/">{t("To the front page")}</Link></Notice>;
  const add = () => run(async () => {
    await adoptQuiz(duplicateQuiz(quiz, quiz.title));
    router.push("/library");
    await opened();
  });
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col px-5 py-6">
      <Scene />
      <Logo />
      <main className="card my-auto text-center">
        <p className="text-6xl" aria-hidden>{quiz.emoji}</p>
        <h1 className="mt-4 text-3xl font-extrabold break-words">{quiz.title || t("Untitled quiz")}</h1>
        {quiz.description && <p className="mt-2 text-lg break-words">{quiz.description}</p>}
        <p className="mt-2 text-mist">{t("{questions}, shared with you", { questions: t(asking(quiz.questions) === 1 ? "{n} question" : "{n} questions", { n: asking(quiz.questions) }) })}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {quizProblems(quiz).length === 0 && <button className="btn btn-main" disabled={busy} onClick={() => { forgetResult(share); setPractising(quiz); begin(); }}>{t("Practise alone")}</button>}
          <button className="btn" disabled={busy} onClick={add}>{t("Add to my quizzes")}</button>
        </div>
        <ErrorText>{error}</ErrorText>
        <p className="mt-4 text-sm text-mist">{t("You get your own copy to host and change.")}</p>
        <Deadline share={share} />
        <Scores share={share} />
      </main>
    </div>
  );
}
