"use client";
import { useState } from "react";
import { useQuizzes } from "@/lib/backend";
import { normalise } from "@/lib/engine";
import { useT } from "@/lib/i18n";
import { duplicateQuestion, isBlank } from "@/lib/quiz";
import type { Question } from "@/lib/types";
import { showModal } from "./ui";

/** Copies questions from the host's other quizzes. Nothing to see while there are none. */
export function BorrowQuestions({ quizId, room, onAdd }: { quizId: string; room: number; onAdd: (questions: Question[]) => void }) {
  const t = useT();
  const others = useQuizzes()?.filter((quiz) => quiz.id !== quizId && quiz.questions.some((q) => !isBlank(q))) ?? [];
  const [open, setOpen] = useState(false);
  if (others.length === 0) return null;
  const add = (questions: Question[]) => {
    onAdd(questions.map(duplicateQuestion));
    setOpen(false);
  };
  return (
    <>
      <button className="btn btn-quiet mt-2 w-full" onClick={() => setOpen(true)}>{t("From another quiz")}</button>
      {open && (
        <dialog ref={showModal} onClose={() => setOpen(false)} aria-labelledby="borrow-title" className="m-auto w-[min(44rem,94vw)] rounded-2xl bg-pine p-5 text-ink backdrop:bg-black/60">
          <h2 id="borrow-title" className="text-2xl font-bold">{t("From another quiz")}</h2>
          <Picker quizzes={others} room={room} onAdd={add} onCancel={() => setOpen(false)} />
        </dialog>
      )}
    </>
  );
}

/** How many at a time. Press again for more. */
const RANDOM = 5;

/** Most quizzes are folded in, so say where the ticked ones are. */
function Ticked({ n }: { n: number }) {
  const t = useT();
  return n > 0 && <span className="ml-2 inline-block rounded-full bg-amber px-2 py-0.5 text-sm text-bark">{t("{n} ticked", { n })}</span>;
}

function Picker({ quizzes, room, onAdd, onCancel }: { quizzes: { id: string; title: string; emoji: string; questions: Question[] }[]; room: number; onAdd: (questions: Question[]) => void; onCancel: () => void }) {
  const t = useT();
  const [search, setSearch] = useState("");
  /** In the order they were ticked. Two quizzes can hold a question with the same id. */
  const [picked, setPicked] = useState<string[]>([]);
  const wanted = normalise(search);
  const all = quizzes.map((quiz) => ({
    quiz,
    questions: quiz.questions.filter((q) => !isBlank(q)).map((question) => ({ key: `${quiz.id}/${question.id}`, question })),
  }));
  const shown = all
    .map(({ quiz, questions }) => ({
      quiz,
      questions: normalise(quiz.title).includes(wanted) ? questions : questions.filter(({ question }) => normalise(question.prompt).includes(wanted)),
    }))
    .filter(({ questions }) => questions.length > 0);
  const chosen = picked.flatMap((key) => all.flatMap(({ questions }) => questions.filter((q) => q.key === key))).map((q) => q.question);
  const toggle = (key: string) => setPicked((now) => (now.includes(key) ? now.filter((k) => k !== key) : [...now, key]));
  /** Out of what is on the list, so a search also works for "five about music". */
  const free = shown.flatMap(({ questions }) => questions).filter(({ key, question }) => question.type !== "slide" && !picked.includes(key));
  const draw = Math.min(RANDOM, free.length, room - chosen.length);
  const surprise = () => setPicked([...picked, ...free.map(({ key }) => ({ key, at: Math.random() })).toSorted((a, b) => a.at - b.at).slice(0, draw).map(({ key }) => key)]);
  return (
    <>
      <input className="field mt-3" type="search" aria-label={t("Search questions")} placeholder={t("Search questions")} value={search} onChange={(e) => setSearch(e.target.value)} />
      <button className="btn mt-3" disabled={draw <= 0} onClick={surprise}>🎲 {t("Tick {n} at random", { n: Math.max(draw, 1) })}</button>
      <div className="mt-3 max-h-[45dvh] space-y-2 overflow-y-auto">
        {shown.length === 0 && <p role="status" className="text-mist">{t("No question with “{search}”.", { search })}</p>}
        {shown.map(({ quiz, questions }) => (
          <details key={quiz.id} open={wanted !== "" || quizzes.length === 1} className="rounded-xl bg-night px-4 py-3">
            <summary className="rounded-lg font-bold break-words">{quiz.emoji} {quiz.title || t("Untitled quiz")}<Ticked n={questions.filter(({ key }) => picked.includes(key)).length} /></summary>
            <ul className="mt-2">
              {questions.map(({ key, question }) => (
                <li key={key}>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 py-1">
                    <input type="checkbox" className="size-5 shrink-0 accent-amber" checked={picked.includes(key)} onChange={() => toggle(key)} />
                    <span className="min-w-0 break-words">{question.prompt || t("Empty question")}</span>
                  </label>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
      {chosen.length > room && <p role="alert" className="mt-2 text-gold">{t("A quiz holds 100 questions, so there is room for {n} more.", { n: room })}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <button className="btn btn-main" disabled={chosen.length === 0 || chosen.length > room} onClick={() => onAdd(chosen)}>
          {chosen.length === 0 ? t("Add questions") : t("Add {questions}", { questions: t(chosen.length === 1 ? "{n} question" : "{n} questions", { n: chosen.length }) })}
        </button>
        <button className="btn btn-quiet ml-auto" onClick={onCancel}>{t("Cancel")}</button>
      </div>
    </>
  );
}
