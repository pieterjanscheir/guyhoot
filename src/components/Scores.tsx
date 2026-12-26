"use client";
import { useEffect, useState } from "react";
import { removeScore, saveScore, serverNow, useCloses, useScores } from "@/lib/backend";
import { shortName } from "@/lib/engine";
import { useT } from "@/lib/i18n";
import { sameLine } from "@/lib/scores";
import { rememberedMe, rememberMe } from "@/lib/seat";
import { Deadline } from "./Deadline";
import { Otter, randomLook } from "./Otter";
import { ConfirmButton, ErrorText, useAction } from "./ui";

/** Everyone who played a shared quiz alone and put their name down. Nothing while there is nobody. Only the owner can take a name off. */
export function Scores({ share, mine }: { share: string; mine?: boolean }) {
  const t = useT();
  const { queue, error } = useAction();
  const scores = useScores(share);
  if (!scores?.length) return null;
  return (
    <section className="mt-6 text-left" aria-label={t("Who played it")}>
      <h2 className="mb-2 text-xl font-bold">{t("Who played it")}</h2>
      <ol data-alike className="max-h-80 space-y-1.5 overflow-y-auto">
        {scores.map((s, i) => (
          // Not just its place: a better score may push it down between two taps.
          <li key={`${s.name} ${s.right} ${s.total} ${scores.slice(0, i).filter((o) => sameLine(o, s)).length}`} className={`flex items-center gap-x-3 ${mine ? "flex-wrap" : ""}`}>
            <span className="w-6 text-right text-mist tabular-nums">{1 + scores.findIndex((o) => o.right / o.total === s.right / s.total)}</span>
            <Otter look={s.look} className="size-9 shrink-0" />
            <span className={`flex-1 truncate font-semibold ${mine ? "min-w-28" : "min-w-0"}`}>{s.name}</span>
            <span className="font-bold tabular-nums">{t("{n} of {total}", { n: s.right, total: s.total })}</span>
            {mine && <ConfirmButton className="btn-quiet ml-auto !px-3 !py-1" confirm={t("Sure?")} onConfirm={() => queue(() => removeScore(share, s))}>{t("Remove")}<span className="sr-only"> {s.name}</span></ConfirmButton>}
          </li>
        ))}
      </ol>
      <ErrorText>{error}</ErrorText>
    </section>
  );
}

export function AddScore({ share, right, total }: { share: string; right: number; total: number }) {
  const t = useT();
  const [name, setName] = useState(() => rememberedMe()?.name ?? "");
  const [look] = useState(() => rememberedMe()?.look ?? randomLook());
  const [done, setDone] = useState(false);
  const closed = (useCloses(share) ?? Infinity) <= serverNow();
  const { run, error, busy } = useAction();
  useEffect(() => setDone(false), [right, total]);
  return (
    <div className="card mt-6">
      {!done && !closed && (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              await saveScore(share, { name, look, right, total });
              rememberMe({ name: name.trim(), look });
              setDone(true);
            });
          }}
        >
          <div className="flex items-center gap-3">
            <Otter look={look} className="size-14 shrink-0" />
            <input className="field min-w-0 flex-1 text-xl font-bold" aria-label={t("Your name")} placeholder={t("Your name")} autoComplete="nickname" value={name} onChange={(e) => setName(shortName(e.target.value))} />
          </div>
          <button className="btn btn-main w-full" disabled={busy || !name.trim()}>{t("Put me on the list")}</button>
          <p className="text-sm text-mist">{t("Everyone with the link to this quiz can see the list. Only your best try counts.")}</p>
        </form>
      )}
      {done && <p role="status" className="font-semibold">{t("You are on the list, with your best try.")}</p>}
      <ErrorText>{error}</ErrorText>
      <Deadline share={share} />
      <Scores share={share} />
    </div>
  );
}
