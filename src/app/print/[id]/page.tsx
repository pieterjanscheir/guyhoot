"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { PictureBoard } from "@/components/PictureBoard";
import { Notice } from "@/components/ui";
import { useQuiz } from "@/lib/backend";
import { correctLabels, isMultiple, optionName, quizProblems, shownOptions } from "@/lib/engine";
import { answerText, useLanguage, useMessage, useT } from "@/lib/i18n";
import type { Question } from "@/lib/types";

/** The quiz on paper: a sheet to fill in, then the answers on a page of their own. */
export default function PrintPage() {
  const t = useT();
  const language = useLanguage();
  const { id } = useParams<{ id: string }>();
  const quiz = useQuiz(id);
  if (quiz === undefined) return null;
  if (quiz === null) return <Notice title={t("This quiz is gone")}><Link className="btn btn-main" href="/library">{t("Back to your quizzes")}</Link></Notice>;
  if (quizProblems(quiz).length > 0) return <Notice title={t("This quiz is not finished yet")}><Link className="btn btn-main" href={`/edit/${quiz.id}`}>{t("Edit")}</Link></Notice>;
  // Blank spellings left in the editor are no answer.
  const questions = quiz.questions.map((q) => ({ ...q, accepted: q.accepted.filter((a) => a.trim()) }));
  const numbers = new Map(questions.filter((q) => q.type !== "slide").map((q, i) => [q.id, i + 1]));
  const answered = questions.filter((q) => (q.type !== "slide" && (correctLabels(q).length > 0 || q.type === "pin" || q.note)) || q.cue);
  return (
    <main className="min-h-dvh bg-white text-black print:min-h-0">
      <div className="mx-auto max-w-3xl p-6 print:max-w-none print:p-0">
        <div className="mb-8 flex flex-wrap gap-2 print:hidden">
          <button className="btn btn-main" onClick={() => print()}>{t("Print")}</button>
          <Link className="btn text-ink" href="/library">{t("Your quizzes")}</Link>
        </div>
        <h1 className="text-3xl font-extrabold break-words">{quiz.title || t("Untitled quiz")}</h1>
        <p className="mt-4 border-b border-black pb-1">{t("Name")}:</p>
        <div className="mt-6 space-y-6">
          {questions.map((q) => (
            <section key={q.id} className={`break-inside-avoid ${q.type === "slide" ? "break-after-avoid" : ""}`}>
              {q.type === "slide"
                ? <h2 className="text-2xl font-extrabold break-words">{q.prompt}</h2>
                : <h2 className="text-lg font-bold break-words">{numbers.get(q.id)}. {q.prompt}</h2>}
              {q.type === "slide" && q.note && <p className="break-words">{q.note}</p>}
              {q.clip && <p>🎵 {t("Play the sound clip.")}</p>}
              {q.image && <img src={q.image} alt="" className="mt-2 max-h-64 object-contain" />}
              <Space q={q} seed={quiz.id} />
            </section>
          ))}
        </div>
        <section className="mt-12 break-before-page">
          <h2 className="text-2xl font-extrabold">{t("Answers")}</h2>
          <ul className="mt-4 space-y-2">
            {answered.map((q) => (
              <li key={q.id} className="break-inside-avoid break-words">
                {q.type === "slide" ? q.prompt : `${numbers.get(q.id)}.`} {q.type === "pin"
                  ? <PictureBoard src={q.image!} spot={q.spot} className="max-h-48" />
                  : <strong>{correctLabels(q).map((text) => answerText(language, q.type, text)).join(q.type === "order" ? " → " : ", ")}</strong>}
                {q.type !== "slide" && q.note && <span> {q.note}</span>}{q.cue && <span> 📝 {q.cue}</span>}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}

/** Where the answer goes. */
function Space({ q, seed }: { q: Question; seed: string }) {
  const t = useT();
  const message = useMessage();
  if (q.type === "slide") return null;
  if (q.type === "pin") return <p>{t("Mark the right spot with a cross.")}</p>;
  if (q.options.length === 0) return <p className="mt-6 border-b border-black text-right">{q.unit ?? "\u00a0"}</p>;
  return (
    <>
      {q.type === "order" && <p>{t("Write 1 next to what comes first, then 2, and so on.")}</p>}
      {isMultiple(q) && <p>{t("More than one answer is right")}</p>}
      <ul className="mt-2 grid gap-x-6 gap-y-1.5 sm:grid-cols-2 print:grid-cols-2">
        {shownOptions(q, seed).map((o) => (
          <li key={o.id} className="flex items-center gap-2"><span className="size-5 shrink-0 border border-black" aria-hidden />{o.image && <img src={o.image} alt="" className="max-h-32 min-w-0 object-contain" />}<span className="min-w-0 break-words">{q.type === "boolean" ? message(o.text) : optionName(q, o)}</span></li>
        ))}
      </ul>
    </>
  );
}
