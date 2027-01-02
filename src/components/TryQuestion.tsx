"use client";
import { useT } from "@/lib/i18n";
import { useState } from "react";
import { AnswerForm } from "@/components/player/AnswerForm";
import { Result } from "@/components/player/Result";
import { Slide } from "@/components/player/Slide";
import { serverNow } from "@/lib/backend";
import { answer, playerView, practise } from "@/lib/engine";
import { newPin } from "@/lib/ids";
import type { Question } from "@/lib/types";
import { focusQuietly, showModal } from "./ui";

/** One question as a phone shows it, to see whether it works before anyone else does. */
export function TryQuestion({ question, disabled }: { question: Question; disabled: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn btn-quiet" disabled={disabled} onClick={() => { document.querySelectorAll("audio").forEach((a) => a.pause()); setOpen(true); }}>{t("Try it")}</button>
      {open && (
        <dialog ref={showModal} onClose={() => setOpen(false)} aria-label={t("On a phone")} className="m-auto w-[min(24.5rem,96vw)] rounded-2xl bg-night p-4 text-ink backdrop:bg-black/60">
          <div className="flex min-h-[min(36rem,80dvh)] flex-col">
            {question.type === "slide" ? <Slide slide={question} /> : <Phone question={question} />}
            <button className="btn btn-quiet mt-3 self-center" onClick={() => setOpen(false)}>{t("Close")}</button>
          </div>
        </dialog>
      )}
    </>
  );
}

function Phone({ question }: { question: Question }) {
  const t = useT();
  const fresh = () => practise({ id: "try", title: "-", emoji: "", description: "", questions: [question], updatedAt: 0 }, newPin(), serverNow());
  const [game, setGame] = useState(fresh);
  const view = playerView(game, "me")!;
  if (!view.result) return <AnswerForm view={view} question={view.question!} solo onAnswer={async (input) => setGame(answer(game, "me", input, serverNow()))} />;
  return (
    <>
      <Result view={view} result={view.result} solo />
      <button ref={focusQuietly} className="btn btn-main mt-4 self-center" onClick={() => setGame(fresh())}>{t("Once more")}</button>
    </>
  );
}
