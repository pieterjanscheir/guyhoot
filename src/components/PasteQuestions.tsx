"use client";
import { T, useLanguage, useMessage, useT } from "@/lib/i18n";
import { useEffect, useRef, useState } from "react";
import { copyText } from "@/lib/copy";
import { AI_INSTRUCTIONS, EXAMPLE, EXAMPLE_NL, parseQuizText } from "@/lib/quiz-text";
import type { Question } from "@/lib/types";
import { ErrorText, useAction } from "./ui";

const mark = (sign: string) => <strong className="text-ink">{sign}</strong>;

/** What was not added yet, by quiz: the back button of a phone closes the whole page. */
const unfinished = new Map<string, { text: string; leftover: boolean }>();

/** Adds many questions at once from plain text. */
export function PasteQuestions({ quizId, room, onAdd }: { quizId: string; room: number; onAdd: (questions: Question[]) => void }) {
  const t = useT();
  const language = useLanguage();
  const message = useMessage();
  const instructions = language === "nl" ? AI_INSTRUCTIONS.replace("[LANGUAGE]", "Dutch") : AI_INSTRUCTIONS;
  const dialog = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState(unfinished.get(quizId)?.text ?? "");
  /** Whether the text is what stayed behind. */
  const [leftover, setLeftover] = useState(unfinished.get(quizId)?.leftover ?? false);
  /** How many went in while others stayed behind. */
  const [left, setLeft] = useState<number | null>(null);
  const [copied, setCopied] = useState<boolean | null>(null);
  useEffect(() => { unfinished.set(quizId, { text, leftover }); }, [quizId, text, leftover]);
  const { run, error, busy } = useAction();
  /** What a file took the place of. */
  const [before, setBefore] = useState("");
  const open = (file: File) => run(async () => {
    const { rowsOf } = await import("@/lib/spreadsheet");
    const rows = await rowsOf(file);
    setBefore(text);
    setText(rows);
    setLeft(null);
    setLeftover(false);
  });
  const { questions, problems, notes, failed } = parseQuizText(text, leftover, language);

  const messages = [
    ...(questions.length > room ? [t("A quiz holds 100 questions, so there is room for {n} more.", { n: room })] : []),
    ...problems.map(message),
    ...notes.map(message),
  ];

  const add = () => {
    onAdd(questions);
    // What could not be read stays, to repair.
    setText(failed);
    setBefore("");
    setLeftover(!!failed);
    setLeft(failed ? questions.length : null);
    if (!failed) dialog.current?.close();
  };

  return (
    <>
      <button className="btn btn-quiet mt-2 w-full" onClick={() => dialog.current?.showModal()}>{t("Paste questions")}</button>
      <dialog
        ref={dialog} aria-labelledby="paste-title"
        className="m-auto max-h-[92dvh] w-[min(44rem,94vw)] overflow-y-auto rounded-2xl bg-pine p-5 text-ink backdrop:bg-black/60"
      >
        <h2 id="paste-title" className="text-2xl font-bold">{t("Paste questions")}</h2>
        <p className="mt-1 text-mist">
          <T
            text="One question per block, with an empty line between. {right} right, {wrong} wrong, {typed} typed answer, {estimate} estimate, {order} in order, {cloud} word cloud, {fact} fact afterwards."
            right={mark("*")} wrong={mark("-")} typed={mark("=")} estimate={mark("~")} order={mark("+")} cloud={mark("?")} fact={mark(">")}
          />
        </p>
        <p className="mt-1 text-mist">{t("Or copy rows from a spreadsheet: question, answers, seconds, number of the right answer.")}</p>
        <label className={`btn mt-3 ${busy ? "opacity-60" : "cursor-pointer"} has-focus-visible:outline-3`}>
          {t("Open an Excel or CSV file")}
          <input
            type="file" className="sr-only" disabled={busy} accept=".xlsx,.csv,.tsv,.txt"
            onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void open(file); }}
          />
        </label>
        {before.trim() && <button className="btn btn-quiet mt-3 ml-2" onClick={() => { setText(before); setBefore(""); }}>{t("Put my text back")}</button>}
        <ErrorText>{error}</ErrorText>
        <textarea
          className="field mt-4 h-72 font-mono text-base" aria-label={t("Questions as text")} spellCheck={false}
          placeholder={language === "nl" ? EXAMPLE_NL : EXAMPLE} value={text} onChange={(e) => { setText(e.target.value); setBefore(""); setLeft(null); if (!e.target.value.trim()) setLeftover(false); }}
        />
        <div aria-live="polite">
          {left !== null && failed && <p className="mt-2 font-semibold">{t(left === 1 ? "{n} question added. Only what still needs work is left here." : "{n} questions added. Only what still needs work is left here.", { n: left })}</p>}
          {messages.length > 0 && (
            <ul className="mt-2 max-h-28 list-disc overflow-y-auto pl-5 text-gold">
              {messages.map((p) => <li key={p}>{p}</li>)}
            </ul>
          )}
        </div>
        {copied === false && (
          <label className="mt-4 block">
            <span className="mb-1 block font-semibold">{t("Copy these instructions by hand")}</span>
            <textarea className="field h-32 font-mono text-base" readOnly value={instructions} onFocus={(e) => e.target.select()} />
          </label>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <button className="btn btn-main" disabled={questions.length === 0 || questions.length > room} onClick={add}>
            {questions.length === 0 ? t("Add questions") : t("Add {questions}", { questions: t(questions.length === 1 ? "{n} question" : "{n} questions", { n: questions.length }) })}
          </button>
          <button
            className="btn"
            onClick={async () => setCopied(await copyText(instructions))}
          >{copied ? t("Copied, paste it into your assistant") : t("Copy instructions for an AI")}</button>
          <button className="btn btn-quiet ml-auto" onClick={() => dialog.current?.close()}>{t("Cancel")}</button>
        </div>
      </dialog>
    </>
  );
}
