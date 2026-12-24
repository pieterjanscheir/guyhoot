"use client";
import { useRef, useState } from "react";
import { copyText } from "@/lib/copy";
import { AI_INSTRUCTIONS, EXAMPLE, parseQuizText } from "@/lib/quiz-text";
import type { Question } from "@/lib/types";

/** Adds many questions at once from plain text. */
export function PasteQuestions({ room, onAdd }: { room: number; onAdd: (questions: Question[]) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState("");
  const [copied, setCopied] = useState<boolean | null>(null);
  const { questions, problems, notes } = parseQuizText(text);

  const messages = [
    ...(questions.length > room ? [`A quiz holds 100 questions, so there is room for ${room} more.`] : []),
    ...problems,
    ...notes,
  ];

  const add = () => {
    onAdd(questions);
    setText("");
    dialog.current?.close();
  };

  return (
    <>
      <button className="btn btn-quiet mt-2 w-full" onClick={() => dialog.current?.showModal()}>Paste questions</button>
      <dialog
        ref={dialog} aria-labelledby="paste-title"
        className="m-auto max-h-[92dvh] w-[min(44rem,94vw)] overflow-y-auto rounded-2xl bg-pine p-5 text-paper backdrop:bg-black/60"
      >
        <h2 id="paste-title" className="text-2xl font-bold">Paste questions</h2>
        <p className="mt-1 text-mist">
          One question per block, with an empty line between. <strong className="text-paper">*</strong> right, <strong className="text-paper">-</strong> wrong, <strong className="text-paper">=</strong> typed answer, <strong className="text-paper">~</strong> estimate, <strong className="text-paper">+</strong> in order, <strong className="text-paper">?</strong> word cloud, <strong className="text-paper">&gt;</strong> fact afterwards.
        </p>
        <textarea
          className="field mt-4 h-72 font-mono text-base" aria-label="Questions as text" spellCheck={false}
          placeholder={EXAMPLE} value={text} onChange={(e) => setText(e.target.value)}
        />
        <div aria-live="polite">
          {messages.length > 0 && (
            <ul className="mt-2 max-h-28 list-disc overflow-y-auto pl-5 text-amber">
              {messages.map((p) => <li key={p}>{p}</li>)}
            </ul>
          )}
        </div>
        {copied === false && (
          <label className="mt-4 block">
            <span className="mb-1 block font-semibold">Copy these instructions by hand</span>
            <textarea className="field h-32 font-mono text-base" readOnly value={AI_INSTRUCTIONS} onFocus={(e) => e.target.select()} />
          </label>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <button className="btn btn-main" disabled={questions.length === 0 || questions.length > room} onClick={add}>
            {questions.length === 0 ? "Add questions" : `Add ${questions.length} ${questions.length === 1 ? "question" : "questions"}`}
          </button>
          <button
            className="btn"
            onClick={async () => setCopied(await copyText(AI_INSTRUCTIONS))}
          >{copied ? "Copied, paste it into your assistant" : "Copy instructions for an AI"}</button>
          <button className="btn btn-quiet ml-auto" onClick={() => dialog.current?.close()}>Cancel</button>
        </div>
      </dialog>
    </>
  );
}
