import { useState } from "react";
import { sendCheer } from "@/lib/backend";
import { CHEERS } from "@/lib/cheers";
import { useT } from "@/lib/i18n";

export function CheerBar({ pin, playerId }: { pin: string; playerId: string }) {
  const t = useT();
  const [sent, setSent] = useState<number | null>(null);
  const send = (kind: number) => {
    if (sent !== null) return;
    setSent(kind);
    // One that gets lost is not worth a message.
    void sendCheer(pin, playerId, kind).catch(() => {});
    setTimeout(() => setSent(null), 1600);
  };
  return (
    <div role="group" aria-label={t("Reactions on the big screen")} className="mt-6 flex justify-center gap-1.5">
      {CHEERS.map(({ mark, name }, kind) => (
        <button
          key={name} type="button" aria-label={t(name)} aria-disabled={sent !== null} onClick={() => send(kind)}
          className={`grid size-12 place-items-center rounded-full bg-moss text-2xl transition ${sent === null ? "active:scale-90" : sent === kind ? "scale-115 bg-amber" : "opacity-40"}`}
        >{mark}</button>
      ))}
    </div>
  );
}
