"use client";
import { useEffect, useSyncExternalStore } from "react";
import { saveQuiz } from "@/lib/backend";
import { download } from "@/lib/download";
import { dropDraft, readDrafts, watchDrafts, type Draft } from "@/lib/drafts";
import { useT } from "@/lib/i18n";
import { newId } from "@/lib/ids";
import { CHANGED_ELSEWHERE } from "@/lib/quiz";
import { ConfirmButton, ErrorText, useAction } from "./ui";

const NONE: Draft[] = [];

/** Edits that could not be saved when their page was left, to save after all. */
export function LostEdits() {
  const drafts = useSyncExternalStore(watchDrafts, readDrafts, () => NONE);
  const some = drafts.length > 0;
  // They are gone after a reload.
  useEffect(() => {
    if (!some) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [some]);
  return drafts.map((draft) => <LostEdit key={draft.quiz.id} draft={draft} />);
}

function LostEdit({ draft: { quiz, version } }: { draft: Draft }) {
  const t = useT();
  const { run, error, busy } = useAction();
  const save = async () => {
    try {
      await saveQuiz(quiz, version);
    } catch (e) {
      if ((e as Error).message !== CHANGED_ELSEWHERE) throw e;
      await saveQuiz({ ...quiz, id: newId(), title: `${quiz.title} ${t("(copy)")}` });
    }
    dropDraft(quiz.id);
  };
  return (
    <section className="mt-6 rounded-xl border-2 border-gold bg-pine p-4">
      <p role="status" className="font-semibold">{t("Your last edit of “{title}” was not saved.", { title: quiz.title || t("Untitled quiz") })}</p>
      <ErrorText>{error}</ErrorText>
      <div className="mt-3 flex flex-wrap gap-2">
        <button className="btn btn-main" disabled={busy} onClick={() => run(save)}>{t("Save it now")}</button>
        <button className="btn" onClick={() => download(`${quiz.title || "quiz"}.json`, JSON.stringify(quiz, null, 2), "application/json")}>{t("Export")}</button>
        <ConfirmButton className="btn-quiet" disabled={busy} confirm={t("Really delete?")} onConfirm={() => dropDraft(quiz.id)}>{t("Delete")}</ConfirmButton>
      </div>
    </section>
  );
}
