"use client";
import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import { Otter } from "@/components/Otter";
import { ConfirmButton, ErrorText, showModal, useAction } from "@/components/ui";
import { removePlayer, setLocked } from "@/lib/backend";
import { T, useT } from "@/lib/i18n";
import type { Game } from "@/lib/types";

export function JoinCode({ pin, size }: { pin: string; size: number }) {
  const t = useT();
  const url = `${location.origin}/play/${pin}`;
  return (
    <a href={url} target="_blank" rel="noreferrer" aria-label={t("Open the join page in a new tab")}>
      <QRCodeSVG aria-label={t("QR code to join")} value={url} size={size} bgColor="#fff3e0" fgColor="#4a2f26" />
    </a>
  );
}

/** The PIN during a game. Behind it: the code for whoever comes late, and who is in. */
export function Room({ game }: { game: Game }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const { run, queue, error, busy } = useAction();
  const { pin, locked } = game;
  const players = Object.values(game.players).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <>
      <button className="cursor-pointer rounded-lg font-bold tracking-wider text-ink underline decoration-dotted underline-offset-4" title={t("Let someone in, or out")} aria-label={t("PIN {pin}: let someone in, or out", { pin })} onClick={() => setOpen(true)}>{pin}</button>
      {open && (
        <dialog ref={showModal} onClose={() => setOpen(false)} aria-label={t("Who is in")} className="m-auto w-[min(44rem,94vw)] rounded-2xl bg-pine p-5 text-ink backdrop:bg-black/60">
          <div className="flex flex-wrap items-center justify-center gap-6 rounded-2xl bg-paper p-5 text-bark">
            <div>
              <p className="text-lg"><T text="Go to {site} and enter" site={<strong>{location.host}</strong>} /></p>
              <p className="text-6xl font-extrabold tracking-wider tabular-nums">{pin.slice(0, 3)} {pin.slice(3)}</p>
              {locked && <p className="mt-1 font-bold">{t("The door is closed: nobody new can come in.")}</p>}
            </div>
            <JoinCode pin={pin} size={150} />
          </div>
          <ul className="mt-4 grid max-h-[40vh] gap-x-6 gap-y-1 overflow-y-auto sm:grid-cols-2">
            {players.map((p) => (
              <li key={p.id} className="flex items-center gap-3">
                <Otter look={p.look} className="size-9 shrink-0" />
                <span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span>
                <ConfirmButton className="btn-quiet px-2 py-1" confirm={t("Sure?")} onConfirm={() => queue(() => removePlayer(pin, p.id))}>{t("Remove")}<span className="sr-only"> {p.name}</span></ConfirmButton>
              </li>
            ))}
          </ul>
          <ErrorText>{error}</ErrorText>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn btn-main" onClick={() => setOpen(false)}>{t("Done")}</button>
            <button className="btn" aria-pressed={locked} disabled={busy} onClick={() => run(() => setLocked(pin, !locked))}>{locked ? t("Reopen the door") : t("Close the door")}</button>
          </div>
        </dialog>
      )}
    </>
  );
}
