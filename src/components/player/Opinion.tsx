import { useState } from "react";
import { giveOpinion } from "@/lib/backend";
import { OPINIONS } from "@/lib/cheers";
import { useT } from "@/lib/i18n";
import { ErrorText, useAction } from "@/components/ui";

/** The host sees how many said what, not who. */
export function Opinion({ pin, playerId }: { pin: string; playerId: string }) {
  const t = useT();
  const [given, setGiven] = useState<number | null>(null);
  const { run, error, busy } = useAction();
  return (
    <fieldset className="mt-6" disabled={busy}>
      <legend className="mx-auto mb-2 text-lg font-bold">{given === null ? t("How was it?") : t("Thanks, passed on without your name.")}</legend>
      <div className="flex justify-center gap-3">
        {OPINIONS.map(({ mark, name }, i) => (
          <button
            key={name} type="button" aria-label={t(name)} aria-pressed={given === i}
            onClick={() => run(async () => { await giveOpinion(pin, playerId, i); setGiven(i); })}
            className={`grid size-14 place-items-center rounded-full text-3xl transition active:scale-90 ${given === i ? "bg-amber" : "bg-moss"}`}
          >{mark}</button>
        ))}
      </div>
      <ErrorText>{error}</ErrorText>
    </fieldset>
  );
}
