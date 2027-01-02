import type { Quiz } from "./types";

/** A version of a quiz that could not be saved when its page was left. Only in this tab: it may be the storage that is full. */
export type Draft = { quiz: Quiz; version: number };

let drafts: Draft[] = [];
const listeners = new Set<() => void>();
const set = (next: Draft[]) => {
  drafts = next;
  for (const listener of listeners) listener();
};

export const keepDraft = (draft: Draft) => set([...drafts.filter((d) => d.quiz.id !== draft.quiz.id), draft]);
export const dropDraft = (id: string) => set(drafts.filter((d) => d.quiz.id !== id));
export const readDrafts = () => drafts;
export const watchDrafts = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
