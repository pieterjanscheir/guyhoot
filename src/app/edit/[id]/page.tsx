"use client";
import { useMessage, useT, type Text } from "@/lib/i18n";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { BorrowQuestions } from "@/components/BorrowQuestions";
import { PasteQuestions } from "@/components/PasteQuestions";
import { QuestionEditor } from "@/components/QuestionEditor";
import { RunningGame } from "@/components/RecentGames";
import { TryQuestion } from "@/components/TryQuestion";
import { ErrorText, Logo, Notice, opened, useAction } from "@/components/ui";
import { createGame, saveQuiz, useQuiz } from "@/lib/backend";
import { mixAnswers, predictable } from "@/lib/answers-mix";
import { quizProblems } from "@/lib/engine";
import { dropDraft, keepDraft, readDrafts } from "@/lib/drafts";
import { CHANGED_ELSEWHERE, MAX_QUESTIONS, duplicateQuestion, isBlank, newQuestion } from "@/lib/quiz";
import { newId } from "@/lib/ids";
import type { Question, Quiz, QuestionType } from "@/lib/types";

export default function EditPage() {
  const t = useT();
  const { id } = useParams<{ id: string }>();
  const quiz = useQuiz(id);
  if (quiz === undefined) return null;
  if (quiz === null)
    return <Notice title={t("This quiz swam away")}><Link className="btn btn-main" href="/library">{t("Back to your quizzes")}</Link></Notice>;
  return <Editor key={id} initial={quiz} />;
}

const LABELS: Record<QuestionType, Text> = { choice: "Choice", boolean: "True or false", text: "Typed", poll: "Poll", estimate: "Estimate", order: "Put in order", cloud: "Word cloud", pin: "On the picture", slide: "Slide" };

function Editor({ initial }: { initial: Quiz }) {
  const t = useT();
  const message = useMessage();
  const router = useRouter();
  // An edit that could not be saved the last time comes back.
  const [draft] = useState(() => readDrafts().find((d) => d.quiz.id === initial.id));
  useEffect(() => dropDraft(initial.id), [initial.id]);
  const [quiz, setQuiz] = useState(draft?.quiz ?? initial);
  const [activeId, setActiveId] = useState(quiz.questions[0]?.id ?? null);
  const [saved, setSaved] = useState(!draft);
  /** Goes up when another device's version is taken over, so every field starts afresh. */
  const [takeovers, setTakeovers] = useState(0);
  const { run, error, busy, setError } = useAction();
  /** Another device was first, so this version has nowhere to go. */
  const [refused, setRefused] = useState(false);
  const latest = useRef(quiz);
  const dirty = useRef(!!draft);
  /** Also while a save is under way, unlike `dirty`. */
  const unsaved = useRef(!!draft);
  /** The stored version our edits build on. */
  const version = useRef(draft?.version ?? initial.updatedAt);
  /** Done when no picture is being shrunk any more. */
  const picture = useRef<Promise<void>>(Promise.resolve());
  /** How many pictures and sounds are still being made smaller. */
  const [working, setWorking] = useState(0);
  const pending = useRef(0);
  /** One that failed after its question was left, where nobody sees the message. */
  const [missed, setMissed] = useState<{ prompt: string; message: string } | null>(null);
  /** Then what is left cannot be mixed. */
  const [mixedOnce, setMixedOnce] = useState(false);
  const saving = useRef<Promise<void>>(Promise.resolve());

  /** Saves run one after another, always with the newest version. */
  const flush = useCallback(() => {
    const latestSave = saving.current
      .catch(() => {})
      .then(async () => {
        while (dirty.current) {
          dirty.current = false;
          try {
            version.current = await saveQuiz(latest.current, version.current);
          } catch (e) {
            dirty.current = true;
            if ((e as Error).message === CHANGED_ELSEWHERE) setRefused(true);
            throw e;
          }
        }
        unsaved.current = false;
        setSaved(true);
      });
    saving.current = latestSave;
    return latestSave;
  }, []);
  /** Also with the pictures that are still on their way. One that fails has said so. */
  const finish = useCallback(async () => {
    while (pending.current > 0) await picture.current.catch(() => {});
    await flush();
  }, [flush]);

  // Another device saved this quiz: follow it, unless there is an unsaved edit here.
  // In that case the save is refused and says so.
  useEffect(() => {
    if (!saved || dirty.current || initial.updatedAt <= version.current) return;
    version.current = initial.updatedAt;
    latest.current = initial;
    setQuiz(initial);
    setTakeovers((n) => n + 1);
    setActiveId((id) => (initial.questions.some((q) => q.id === id) ? id : (initial.questions[0]?.id ?? null)));
  }, [initial, saved]);

  /** Takes a function, so slow edits such as pictures build on what is there by then. */
  const update = (edit: (quiz: Quiz) => Quiz) => {
    latest.current = edit(latest.current);
    dirty.current = true;
    unsaved.current = true;
    setSaved(false);
    setQuiz(latest.current);
  };
  const change = (next: Quiz) => update(() => next);

  useEffect(() => {
    if (!dirty.current) return;
    const timer = setTimeout(
      () => flush().then(() => setError(null), (e: Error) => setError(e.message)),
      500,
    );
    return () => clearTimeout(timer);
  }, [quiz, flush, setError]);

  useEffect(() => {
    const save = () => void flush().catch(() => {});
    const rescue = () => {
      if (!unsaved.current && pending.current === 0) return;
      finish().catch(() => keepDraft({ quiz: latest.current, version: version.current }));
    };
    // A reload is too fast for a save. While the browser asks, it gets done.
    const ask = (e: BeforeUnloadEvent) => {
      if (!unsaved.current && pending.current === 0) return;
      save();
      e.preventDefault();
    };
    window.addEventListener("beforeunload", ask);
    // The last sign of life on a phone.
    document.addEventListener("visibilitychange", save);
    window.addEventListener("pagehide", save);
    return () => {
      window.removeEventListener("beforeunload", ask);
      document.removeEventListener("visibilitychange", save);
      window.removeEventListener("pagehide", save);
      // The back button does not ask. What cannot be saved waits in the library.
      rescue();
    };
  }, [flush, finish]);

  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => { here.current = false; };
  }, []);
  /** A picture can take a while. Whoever is somewhere else by then stays there. */
  const go = useCallback((to: string) => { if (here.current) router.push(to); }, [router]);
  const problems = quizProblems(quiz);
  const at = quiz.questions.findIndex((q) => q.id === activeId);
  const active = quiz.questions[at];

  const setQuestions = (questions: Question[]) => change({ ...quiz, questions });
  const full = quiz.questions.length >= MAX_QUESTIONS;
  const insert = (q: Question, position: number) => {
    setQuestions(quiz.questions.toSpliced(position, 0, q));
    setActiveId(q.id);
  };
  // Pasting replaces the blank question a new quiz starts with.
  const written = quiz.questions.filter((q) => !isBlank(q));
  const paste = (added: Question[]) => {
    setQuestions([...written, ...added]);
    setActiveId(added[0]!.id);
  };
  const move = (from: number, to: number) => {
    const list = [...quiz.questions];
    const [q] = list.splice(from, 1);
    list.splice(to, 0, q!);
    setQuestions(list);
  };
  /** The question being dragged. With a finger or the keyboard there are the buttons. */
  const [dragged, setDragged] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const drop = (to: number) => {
    const from = quiz.questions.findIndex((q) => q.id === dragged);
    if (from >= 0 && from !== to) move(from, to);
  };
  const editor = useRef<HTMLElement>(null);
  const strip = useRef<HTMLOListElement>(null);
  // Only the strip itself: the page stays where it is.
  useEffect(() => {
    const list = strip.current!;
    const card = list.children[at]?.getBoundingClientRect();
    if (!card) return;
    const box = list.getBoundingClientRect();
    list.scrollLeft += Math.max(0, card.right - box.right + 8) + Math.min(0, card.left - box.left - 8);
    list.scrollTop += Math.max(0, card.bottom - box.bottom + 8) + Math.min(0, card.top - box.top - 8);
  }, [activeId, at]);
  const fresh = useRef(false);
  /** On a phone the question itself is far below the list. */
  const add = (position: number) => {
    insert(newQuestion(), position);
    fresh.current = true;
  };
  const activeNow = useRef(activeId);
  useEffect(() => { activeNow.current = activeId; }, [activeId]);
  const goTo = useCallback(() => {
    editor.current!.scrollIntoView();
    editor.current!.querySelector("textarea")?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (fresh.current) goTo();
    fresh.current = false;
  }, [activeId, goTo]);
  const show = (id: string) => {
    if (id === activeId) return goTo();
    fresh.current = true;
    setActiveId(id);
  };
  const [gone, setGone] = useState<{ question: Question; at: number }[]>([]);
  const removed = gone.at(-1);
  const remove = () => {
    setGone([...gone, { question: active!, at }]);
    const rest = quiz.questions.filter((q) => q.id !== activeId);
    setQuestions(rest);
    setActiveId(rest[Math.min(at, rest.length - 1)]?.id ?? null);
  };

  /** Two versions are better than a lost one. */
  const keepMine = () => run(async () => {
    // Also when a picture failed: the rest is worth as much.
    await picture.current.catch(() => {});
    const id = newId();
    for (let kept: Quiz | null = null; kept !== latest.current;) {
      kept = latest.current;
      await saveQuiz({ ...kept, id, title: `${kept.title} ${t("(copy)")}` });
    }
    dirty.current = false;
    unsaved.current = false;
    go(`/edit/${id}`);
  });
  // The browser itself only asks when the page is left for good.
  const stuck = refused || error !== null;
  const leaving = useRef(false);
  useEffect(() => {
    const leave = (e: MouseEvent) => {
      const link = (e.target as Element).closest?.("a[href]");
      const to = link?.getAttribute("href");
      if (!to || to.startsWith("#") || (!unsaved.current && pending.current === 0) || e.ctrlKey || e.metaKey || e.shiftKey) return;
      // Whoever clicks again does not want to wait any longer.
      if ((stuck || leaving.current) && confirm(t("Your last edit is not saved. Leave without it?"))) {
        // Said out loud, so nothing is kept.
        unsaved.current = false;
        dirty.current = false;
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      if (stuck || leaving.current) return;
      leaving.current = true;
      finish().then(() => go(to), (failed: Error) => setError(failed.message)).finally(() => { leaving.current = false; });
    };
    document.addEventListener("click", leave, true);
    return () => document.removeEventListener("click", leave, true);
  }, [stuck, t, finish, go, setError]);

  const undo = () => {
    insert(removed!.question, Math.min(removed!.at, quiz.questions.length));
    setGone(gone.slice(0, -1));
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 sm:px-5">
      <header className="flex flex-wrap items-center gap-3">
        <Logo href="/library" />
        <span className="mr-auto text-sm text-mist" aria-live="polite">{saved && working === 0 ? t("Saved") : t("Saving…")}</span>
        {problems.length > 0 && <a href="#to-do" className="py-2 underline underline-offset-4">{t("{n} to do", { n: problems.length })}</a>}
        <button
          className="btn btn-main" disabled={problems.length > 0 || busy}
          onClick={() => run(async () => { await picture.current; await flush(); go(`/host/${await createGame(quiz.id)}`); await opened(); })}
        >{t("Host this quiz")}</button>
      </header>
      {error && (
        <div className="sticky top-2 z-20 mt-3 flex flex-wrap items-center gap-3 rounded-xl border-2 border-no bg-pine px-4 py-3">
          <div className="min-w-0 flex-1 basis-60"><ErrorText>{error}</ErrorText></div>
          {refused && <button className="btn btn-main" disabled={busy} onClick={keepMine}>{t("Keep mine as a copy")}</button>}
        </div>
      )}
      {missed && (
        <div role="alert" className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border-2 border-no bg-pine px-4 py-3">
          <p className="min-w-0 flex-1 basis-60"><strong>{missed.prompt || t("Empty question")}</strong><br />{message(missed.message)}</p>
          <button className="btn btn-quiet" aria-label={t("Hide this message")} onClick={() => setMissed(null)}>✕</button>
        </div>
      )}
      <RunningGame />

      <section className="mt-6 grid gap-3 sm:grid-cols-[5rem_1fr_1fr]" aria-label={t("Quiz details")}>
        <input className="field text-center text-2xl" aria-label={t("Quiz emoji")} maxLength={16} value={quiz.emoji} onChange={(e) => change({ ...quiz, emoji: e.target.value })} />
        <input className="field text-xl font-bold" aria-label={t("Quiz title")} placeholder={t("Quiz title")} maxLength={80} value={quiz.title} onChange={(e) => change({ ...quiz, title: e.target.value })} />
        <input className="field" aria-label={t("Description")} placeholder={t("Short description (optional)")} maxLength={200} value={quiz.description} onChange={(e) => change({ ...quiz, description: e.target.value })} />
      </section>

      <div className="mt-6 grid items-start gap-5 lg:grid-cols-[17rem_1fr]">
        <nav aria-label={t("Questions")} className="min-w-0">
          <ol ref={strip} className="flex gap-2 overflow-x-auto p-1 lg:max-h-[65vh] lg:flex-col">
            {quiz.questions.map((q, i) => (
              // Firefox cannot drag a button, so the row itself is dragged. Keyboard and touch have the arrow buttons.
              // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
              <li
                key={q.id} className={`w-44 shrink-0 rounded-xl lg:w-auto ${over === q.id && dragged !== q.id ? "outline-3 outline-gold" : ""} ${dragged === q.id ? "opacity-50" : ""}`}
                draggable
                onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", q.prompt); setDragged(q.id); }}
                onDragOver={(e) => { if (dragged) { e.preventDefault(); setOver(q.id); } }}
                onDrop={(e) => { e.preventDefault(); drop(i); }}
                onDragEnd={() => { setDragged(null); setOver(null); }}
              >
                <button
                  onClick={() => setActiveId(q.id)} aria-current={q.id === activeId}
                  className={`w-full rounded-xl p-3 text-left ${q.id === activeId ? "bg-amber text-bark" : "bg-pine hover:bg-moss"}`}
                >
                  <span className="flex justify-between text-sm opacity-80">
                    <span>{i + 1}. {t(LABELS[q.type])}</span>
                    {problems.some((p) => p.questionId === q.id) && <span className="font-bold">{t("to do")}</span>}
                  </span>
                  <span className="block truncate font-semibold">{q.prompt || t("Empty question")}</span>
                </button>
              </li>
            ))}
          </ol>
          <button className="btn mt-3 w-full" disabled={full} onClick={() => add(quiz.questions.length)}>{full ? t("Full: {n} questions", { n: MAX_QUESTIONS }) : t("Add question")}</button>
          <PasteQuestions quizId={quiz.id} room={MAX_QUESTIONS - written.length} onAdd={paste} />
          <BorrowQuestions quizId={quiz.id} room={MAX_QUESTIONS - written.length} onAdd={paste} />
        </nav>

        <main ref={editor} className="min-w-0 scroll-mt-4">
          {removed && (
            <div role="status" className="mb-4 flex flex-wrap items-center gap-x-3 rounded-xl bg-moss px-4 py-2">
              <span className="min-w-0 flex-1 basis-60 truncate">{t("Deleted: {question}", { question: removed.question.prompt || t("Empty question") })}</span>
              <button className="btn btn-main" disabled={full} onClick={undo}>{t("Undo")}</button>
              <button className="btn btn-quiet" aria-label={t("Hide this message")} onClick={() => setGone([])}>✕</button>
            </div>
          )}
          {active ? (
            <QuestionEditor
              key={`${active.id}:${takeovers}`}
              question={active}
              onChange={(edit) =>
                update((now) => ({ ...now, questions: now.questions.map((q) => (q.id === active.id ? edit(q) : q)) }))
              }
              onSameTime={quiz.questions.some((q) => q.type !== "slide" && q.seconds !== active.seconds)
                ? () => setQuestions(quiz.questions.map((q) => (q.type === "slide" ? q : { ...q, seconds: active.seconds })))
                : undefined}
              onPicture={(done) => {
                pending.current++;
                setWorking(pending.current);
                const { id, prompt } = active;
                done.catch((e: Error) => { if (activeNow.current !== id) setMissed({ prompt, message: e.message }); })
                  .finally(() => setWorking(--pending.current));
                // Several can be on their way at once.
                const all = Promise.allSettled([picture.current, done]).then((results) => {
                  for (const one of results) if (one.status === "rejected") throw one.reason;
                });
                picture.current = all;
                // Whoever waits for it hears about a failure; later attempts are not held up by it.
                all.catch(() => { if (picture.current === all) picture.current = Promise.resolve(); });
              }}
              toolbar={
                <div className="flex flex-wrap gap-2">
                  <button className="btn btn-quiet" disabled={at === 0} onClick={() => move(at, at - 1)}>{t("Move up")}</button>
                  <button className="btn btn-quiet" disabled={at === quiz.questions.length - 1} onClick={() => move(at, at + 1)}>{t("Move down")}</button>
                  <button className="btn btn-quiet" disabled={full} onClick={() => insert(duplicateQuestion(active), at + 1)}>{t("Copy")}</button>
                  <button className="btn btn-quiet" onClick={remove}>{t("Delete")}</button>
                  <TryQuestion question={active} disabled={problems.some((p) => p.questionId === active.id)} />
                </div>
              }
            />
          ) : (
            <p className="card py-14 text-center text-mist">{t("Add a question to get going.")}</p>
          )}
          {active && <button className="btn mt-4 w-full lg:w-auto" disabled={full} onClick={() => add(at + 1)}>{t("New one after this")}</button>}
          {predictable(quiz.questions) && !mixedOnce && (
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-pine px-4 py-3">
              <p className="min-w-0 flex-1 basis-60">{t("The right answer is nearly always in the same place. Players notice.")}</p>
              <button className="btn" onClick={() => { update((now) => ({ ...now, questions: mixAnswers(now.questions, Math.random) })); setMixedOnce(true); }}>{t("Mix the answers")}</button>
            </div>
          )}
          {problems.length > 0 && (
            <div id="to-do" className="mt-4 text-mist">
              <p className="font-semibold text-ink">{t("Before you can host")}</p>
              <ul className="mt-1 list-disc pl-5">
                {problems.map((p, i) => (
                  <li key={i}>
                    {p.questionId
                      ? <button className="py-0.5 text-left underline underline-offset-4" onClick={() => show(p.questionId!)}>{message(p.message)}</button>
                      : message(p.message)}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
