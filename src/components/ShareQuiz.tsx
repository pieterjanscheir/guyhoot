"use client";
import { useT } from "@/lib/i18n";
import { useRef, useState } from "react";
import { libraryLink, shareQuiz, unshareQuiz } from "@/lib/backend";
import { copyText } from "@/lib/copy";
import type { Quiz } from "@/lib/types";
import { ChooseDeadline } from "./Deadline";
import { Scores } from "./Scores";
import { ConfirmButton, ErrorText, showModal, useAction } from "./ui";

/** A link with which others can copy this quiz. It never gives access to the quiz itself. */
export function ShareQuiz({ quiz, shared }: { quiz: Quiz; shared: boolean }) {
  const t = useT();
  const field = useRef<HTMLInputElement>(null);
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const { run, error, busy } = useAction();
  const open = () => run(async () => {
    setLink(`${location.origin}/get/${await shareQuiz(quiz.id)}`);
    setCopied(false);
  });
  const stop = () => run(async () => {
    await unshareQuiz(quiz.id);
    setLink("");
  });
  return (
    <>
      <button className="btn btn-quiet" disabled={busy} onClick={open}>{shared ? t("Shared ✓") : t("Share")}</button>
      <ErrorText>{error}</ErrorText>
      {/* Only there while open: one in every card made the library slow in Safari's engine. */}
      {link && <dialog ref={showModal} onClose={() => setLink("")} aria-label={t("Share {title}", { title: quiz.title })} className="m-auto w-[min(32rem,94vw)] rounded-2xl bg-pine p-5 text-ink backdrop:bg-black/60">
        <h2 className="text-2xl font-bold break-words">{t("Share {title}", { title: quiz.title })}</h2>
        <p className="mt-1">{t("Whoever opens this link can practise the quiz and take a copy. They see the answers, and cannot change yours. Whoever plays it alone can put their score on a list here.")}</p>
        {!libraryLink() && <p className="mt-2 text-gold">{t("Without a server the link only works in this browser.")}</p>}
        <input ref={field} className="field mt-4" readOnly aria-label={t("Link to this quiz")} value={link} onFocus={(e) => e.target.select()} />
        <ChooseDeadline quizId={quiz.id} share={link.split("/").pop()!} />
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            className="btn btn-main"
            onClick={async () => { if (await copyText(link)) setCopied(true); else field.current?.focus(); }}
          >{copied ? t("Copied") : t("Copy link")}</button>
          <button className="btn" onClick={() => setLink("")}>{t("Done")}</button>
          <ConfirmButton className="btn-quiet ml-auto" disabled={busy} confirm={t("Stop, and delete the scores?")} onConfirm={stop}>{t("Stop sharing")}</ConfirmButton>
        </div>
        <ErrorText>{error}</ErrorText>
        <Scores mine share={link.split("/").pop()!} />
      </dialog>}
    </>
  );
}
