"use client";
import { useLanguage, useT } from "@/lib/i18n";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { LostEdits } from "@/components/LostEdits";
import { NewVersion } from "@/components/NewVersion";
import { OfferedLibrary, OtherDevice } from "@/components/OtherDevice";
import { RecentGames, RunningGame } from "@/components/RecentGames";
import { ShareQuiz } from "@/components/ShareQuiz";
import { Scene } from "@/components/Scene";
import { ConfirmButton, ErrorText, Logo, opened, useAction } from "@/components/ui";
import { createGame, deleteQuiz, saveQuiz, useQuizzes, useSharedIds } from "@/lib/backend";
import { copyText } from "@/lib/copy";
import { download } from "@/lib/download";
import { asking, minutesFor, normalise, quizProblems } from "@/lib/engine";
import { readyMadeFor } from "@/lib/ready-made";
import { asText } from "@/lib/quiz-text";
import { duplicateQuiz, isBlank, newQuiz, notYetIn, parseQuizFile } from "@/lib/quiz";
import type { Quiz } from "@/lib/types";

export default function Library() {
  const t = useT();
  const language = useLanguage();
  const quizzes = useQuizzes();
  const shared = useSharedIds();
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);
  const { run, error, busy } = useAction();

  const [deleted, setDeleted] = useState<{ quiz: Quiz; shared: boolean } | null>(null);
  /** Back already, for example on another device. */
  const gone = deleted && quizzes && !quizzes.some((q) => q.id === deleted.quiz.id) ? deleted : null;
  const remove = (quiz: Quiz) => run(async () => {
    await deleteQuiz(quiz.id);
    setDeleted({ quiz, shared: shared.includes(quiz.id) });
  });

  const [added, setAdded] = useState<{ n: number; known: number; bad: string[] } | null>(null);
  const importFile = (picked: File) => run(async () => {
    setAdded(null);
    // The file may bring it back with another id.
    setDeleted(null);
    // What was just added has to be in sight.
    setSearch("");
    const text = await picked.text();
    const bad: string[] = [];
    const all = parseQuizFile(text, (title) => bad.push(title || t("Untitled quiz")));
    // A list, also of one. A quiz by itself is just that quiz.
    const backup = text.trimStart().startsWith("[");
    // One quiz on purpose may be a second copy; a backup only fills in what is gone.
    const fresh = backup ? notYetIn(quizzes!, all) : all;
    // Last one first, so the library shows them in the order of the file.
    let n = 0;
    try {
      for (const quiz of fresh.toReversed()) {
        await saveQuiz(quiz);
        n++;
      }
    } finally {
      // Also when the storage was full halfway.
      if (backup) setAdded({ n, known: all.length - fresh.length, bad });
    }
  });

  const [search, setSearch] = useState("");
  const wanted = normalise(search);
  const found = quizzes?.filter((q) => normalise([q.title, q.description, ...q.questions.flatMap((one) => [one.prompt, ...one.options.map((o) => o.text), ...one.accepted])].join(" ")).includes(wanted));

  // By its content too: one from a backup has another id.
  const missing = useMemo(() => (quizzes ? notYetIn(quizzes, readyMadeFor(language).filter((r) => !quizzes.some((q) => q.id === r.id))) : []), [quizzes, language]);

  const create = () => run(async () => {
    // The one nobody wrote anything in yet will do.
    const empty = quizzes!.find((q) => !q.title && !q.description && q.questions.every(isBlank));
    const quiz = empty ?? newQuiz();
    if (!empty) await saveQuiz(quiz);
    router.push(`/edit/${quiz.id}`);
    await opened();
  });

  return (
    <main className="mx-auto max-w-5xl px-5 py-6">
      <Scene />
      <NewVersion />
      <header className="flex items-center justify-between"><Logo /><Link href="/" className="btn btn-quiet">{t("Join a game")}</Link></header>
      <OfferedLibrary />
      <LostEdits />
      <RunningGame />
      <div className="mt-10 mb-6 flex flex-wrap items-center gap-3">
        <h1 className="mr-auto text-4xl font-extrabold tracking-tight">{t("Your quizzes")}</h1>
        <button className="btn" disabled={busy || !quizzes} onClick={() => file.current?.click()}>{t("Import")}</button>
        <button className="btn btn-main" onClick={create} disabled={busy || !quizzes}>{t("New quiz")}</button>
        <input
          ref={file} type="file" accept="application/json,.json" hidden aria-label={t("Import a quiz file")}
          onChange={(e) => {
            const picked = e.target.files?.[0];
            e.target.value = "";
            if (picked) void importFile(picked);
          }}
        />
      </div>
      {/* In sight, also for a button far down the page. */}
      {error && <div className="sticky top-2 z-20 mb-4 rounded-xl border-2 border-no bg-pine px-4 py-3"><ErrorText>{error}</ErrorText></div>}
      {added && <p role="status" className="mb-4 text-lg">{t("Added: {n}. Already here: {known}.", { n: added.n, known: added.known })}{added.bad.length > 0 && <> {t("Could not be read: {titles}.", { titles: added.bad.join(", ") })}</>}</p>}
      {gone && (
        <div role="status" className="sticky top-2 z-10 mb-4 flex flex-wrap items-center gap-x-3 rounded-xl bg-moss px-4 py-2">
          <span className="min-w-0 flex-1 basis-60">
            <span className="block truncate">{t("Deleted: {question}", { question: gone.quiz.title || t("Untitled quiz") })}</span>
            {gone.shared && <span className="block text-sm">{t("Its link has stopped working, also after undoing.")}</span>}
          </span>
          <button className="btn btn-main" disabled={busy} onClick={() => run(async () => { await saveQuiz(gone.quiz, gone.quiz.updatedAt); setDeleted(null); })}>{t("Undo")}</button>
          <button className="btn btn-quiet" aria-label={t("Hide this message")} onClick={() => setDeleted(null)}>✕</button>
        </div>
      )}
      {quizzes?.length === 0 && (
        <div className="card py-14 text-center">
          <p className="text-xl font-bold">{t("No quizzes yet")}</p>
          <p className="mt-1 text-mist">{t("Start with one question. You can add the rest later.")}</p>
        </div>
      )}
      {quizzes && (quizzes.length > 6 || search) && (
        <input className="field mb-4" type="search" aria-label={t("Search your quizzes")} placeholder={t("Search your quizzes")} value={search} onChange={(e) => setSearch(e.target.value)} />
      )}
      {quizzes && quizzes.length > 0 && found?.length === 0 && <p className="text-mist" role="status">{t("No quiz with “{search}”.", { search })}</p>}
      <ul className="grid gap-4 md:grid-cols-2">
        {found?.map((quiz) => {
          const ready = quizProblems(quiz).length === 0;
          return (
            <li key={quiz.id} className="card flex flex-col gap-4">
              <div className="flex gap-4">
                <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-moss text-3xl" aria-hidden>{quiz.emoji}</span>
                <div className="min-w-0">
                  <h2 className="text-xl font-bold break-words">{quiz.title || t("Untitled quiz")}</h2>
                  <p className="text-mist">
                    {t(asking(quiz.questions) === 1 ? "{n} question" : "{n} questions", { n: asking(quiz.questions) })}
                    {ready && <span>, {t(minutesFor(quiz.questions) === 1 ? "about {n} minute" : "about {n} minutes", { n: minutesFor(quiz.questions) })}</span>}
                    {!ready && <span className="text-gold">{t(", not finished yet")}</span>}
                  </p>
                  {quiz.description && <p className="mt-1 break-words">{quiz.description}</p>}
                </div>
              </div>
              <div className="mt-auto flex flex-wrap gap-2">
                <button
                  className="btn btn-main" disabled={!ready || busy}
                  onClick={() => run(async () => { router.push(`/host/${await createGame(quiz.id)}`); await opened(); })}
                >{t("Host")}</button>
                <Link className="btn" href={`/edit/${quiz.id}`}>{t("Edit")}</Link>
                {ready && <Link className="btn btn-quiet" href={`/practice/${quiz.id}`}>{t("Practise")}</Link>}
                {(ready || shared.includes(quiz.id)) && <ShareQuiz quiz={quiz} shared={shared.includes(quiz.id)} />}
                <More title={quiz.title}>
                  {ready && <Link className="btn btn-quiet" href={`/print/${quiz.id}`}>{t("Print")}</Link>}
                  <button className="btn btn-quiet" disabled={busy} onClick={() => run(() => saveQuiz(duplicateQuiz(quiz, `${quiz.title} ${t("(copy)")}`)))}>{t("Copy")}</button>
                  <button className="btn btn-quiet" onClick={() => download(`${quiz.title || "quiz"}.json`, JSON.stringify(quiz, null, 2), "application/json")}>{t("Export")}</button>
                  <CopyAsText quiz={quiz} />
                  <ConfirmButton className="btn-quiet" disabled={busy} confirm={t("Really delete?")} onConfirm={() => remove(quiz)}>{t("Delete")}</ConfirmButton>
                </More>
              </div>
            </li>
          );
        })}
      </ul>
      {missing.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 text-2xl font-bold">{t("Ready-made quizzes")}</h2>
          <ul data-alike className="space-y-2">
            {missing.map((quiz) => (
              <li key={quiz.id} className="flex items-center gap-4 rounded-xl bg-pine px-4 py-3">
                <span className="text-2xl" aria-hidden>{quiz.emoji}</span>
                <span className="min-w-0 flex-1"><span className="block font-bold">{quiz.title}</span><span className="text-mist">{t("{n} questions", { n: asking(quiz.questions) })}. {quiz.description}</span></span>
                <button className="btn shrink-0" aria-label={t("Add {title}", { title: quiz.title })} disabled={busy} onClick={() => { setSearch(""); void run(() => saveQuiz(quiz, quiz.updatedAt)); }}>{t("Add")}</button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <RecentGames />
      {quizzes && quizzes.length > 0 && (
        <p className="mt-10 flex flex-wrap items-center gap-3 text-mist">
          <button className="btn" onClick={() => download(`otterquiz ${new Date().toLocaleDateString("sv")}.json`, JSON.stringify(quizzes, null, 2), "application/json")}>{t("Download all quizzes")}</button>
          {t("Import that file to get back what is gone.")}
        </p>
      )}
      <OtherDevice />
    </main>
  );
}

/** To let an AI translate it or write more like it, and paste that back in the editor. */
function CopyAsText({ quiz }: { quiz: Quiz }) {
  const t = useT();
  const [said, setSaid] = useState<string | null>(null);
  const copy = async () => {
    const { text, left } = asText(quiz.questions);
    const copied = await copyText(text);
    if (!copied) download(`${quiz.title || "quiz"}.txt`, text, "text/plain");
    setSaid([copied ? t("Copied, without pictures and sounds.") : t("Saved as a file, without pictures and sounds."), ...(left > 0 ? [t("Left out: {n}.", { n: left })] : [])].join(" "));
  };
  return (
    <>
      <button className="btn btn-quiet" title={t("Paste it back with “Paste questions” in the editor, or give it to an AI")} onClick={() => void copy()}>{t("Copy as text")}</button>
      <p role="status" className={said ? "order-last basis-full" : "sr-only"}>{said}</p>
    </>
  );
}

/** What is not needed every evening. A row of eight buttons on every quiz hides the one you want. */
function More({ title, children }: { title: string; children: React.ReactNode }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn btn-quiet" aria-expanded={open} aria-label={`${t("More")}: ${title}`} onClick={() => setOpen(!open)}>{t("More")} <span aria-hidden>{open ? "▴" : "▾"}</span></button>
      {open && <div className="flex basis-full flex-wrap gap-2 border-t border-moss pt-2">{children}</div>}
    </>
  );
}
