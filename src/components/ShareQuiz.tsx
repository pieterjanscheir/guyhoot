"use client";
import { useRef, useState } from "react";
import { shareQuiz, unshareQuiz } from "@/lib/backend";
import { copyText } from "@/lib/copy";
import type { Quiz } from "@/lib/types";
import { ErrorText, useAction } from "./ui";

/** A link with which others can copy this quiz. It never gives access to the quiz itself. */
export function ShareQuiz({ quiz }: { quiz: Quiz }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const { run, error, busy } = useAction();
  const open = () => run(async () => {
    setLink(`${location.origin}/get/${await shareQuiz(quiz.id)}`);
    setCopied(false);
    dialog.current?.showModal();
  });
  const stop = () => run(async () => {
    await unshareQuiz(quiz.id);
    dialog.current?.close();
  });
  return (
    <>
      <button className="btn btn-quiet" disabled={busy} onClick={open}>Share</button>
      <ErrorText>{error}</ErrorText>
      <dialog ref={dialog} aria-label={`Share ${quiz.title}`} className="m-auto w-[min(32rem,94vw)] rounded-2xl bg-pine p-5 text-paper backdrop:bg-black/60">
        <h2 className="text-2xl font-bold break-words">Share {quiz.title}</h2>
        <p className="mt-1">Whoever opens this link can practise the quiz and take a copy. They see the answers, and cannot change yours.</p>
        <input ref={field} className="field mt-4" readOnly aria-label="Link to this quiz" value={link} onFocus={(e) => e.target.select()} />
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            className="btn btn-main"
            onClick={async () => { if (await copyText(link)) setCopied(true); else field.current?.focus(); }}
          >{copied ? "Copied" : "Copy link"}</button>
          <button className="btn" onClick={() => dialog.current?.close()}>Done</button>
          <button className="btn btn-quiet ml-auto" disabled={busy} onClick={stop}>Stop sharing</button>
        </div>
        <ErrorText>{error}</ErrorText>
      </dialog>
    </>
  );
}
