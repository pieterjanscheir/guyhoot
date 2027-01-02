"use client";
import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import { Otter } from "@/components/Otter";
import { ConfirmButton, ErrorText, showModal, useAction } from "@/components/ui";
import { removePlayer, setLocked } from "@/lib/backend";
import { T, useT } from "@/lib/i18n";
import type { Game, Player } from "@/lib/types";

/** With a `seat` whoever scans it carries on as that player. */
export function JoinCode({ pin, seat, className = "size-38" }: { pin: string; seat?: Pick<Player, "id" | "name">; className?: string }) {
  const t = useT();
  const url = `${location.origin}/play/${pin}${seat ? `#${seat.id}` : ""}`;
  return (
    <a href={url} target="_blank" rel="noreferrer" aria-label={seat ? t("Other phone for {name}", { name: seat.name }) : t("Open the join page in a new tab")}>
      <QRCodeSVG className={`${className} low:size-28`} aria-label={t("QR code to join")} value={url} bgColor="#fff3e0" fgColor="#4a2f26" />
    </a>
  );
}

/** The PIN during a game. Behind it: the code for whoever comes late, and who is in. */
export function Room({ game }: { game: Game }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [mover, setMover] = useState<string | null>(null);
  const moving = mover ? game.players[mover] : undefined;
  const { run, queue, error, busy } = useAction();
  const { pin, locked } = game;
  const players = Object.values(game.players).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <>
      <button className="cursor-pointer rounded-lg font-bold tracking-wider -outline-offset-2 text-ink underline decoration-dotted underline-offset-4" title={t("Let someone in, or out")} aria-label={t("PIN {pin}: let someone in, or out", { pin })} onClick={() => setOpen(true)}>{pin}</button>
      {open && (
        <dialog ref={showModal} onClose={() => { setOpen(false); setMover(null); }} aria-label={t("Who is in")} className="m-auto w-[min(44rem,94vw)] rounded-2xl bg-pine p-5 whitespace-normal text-ink backdrop:bg-black/60">
          <div className="flex flex-wrap items-center justify-center gap-6 rounded-2xl bg-paper p-5 text-bark">
            <div aria-live="polite" className={moving ? "min-w-0 flex-1 basis-60" : ""}>{moving ? (
              <div>
                <p className="text-2xl font-bold break-words">{moving.name}</p>
                <p className="mt-1 text-lg">{t("Scan this with the other phone. The shells come along, and the old phone is out.")}</p>
                <button className="mt-2 cursor-pointer py-1 font-bold underline underline-offset-4" onClick={() => setMover(null)}>{t("Back to the PIN")}</button>
              </div>
            ) : <div>
              <p className="text-lg"><T text="Go to {site} and enter" site={<strong>{location.host}</strong>} /></p>
              <p className="text-6xl font-extrabold tracking-wider tabular-nums">{pin.slice(0, 3)} {pin.slice(3)}</p>
              {locked && <p className="mt-1 font-bold">{t("The door is closed: nobody new can come in.")}</p>}
            </div>}</div>
            <JoinCode pin={pin} seat={moving} />
          </div>
          <ul data-alike className="mt-4 grid grid-cols-[minmax(0,1fr)] max-h-[40vh] gap-x-6 gap-y-1 overflow-y-auto sm:grid-cols-[repeat(2,minmax(0,1fr))]">
            {players.map((p) => (
              <li key={p.id} className="flex items-center gap-3">
                <Otter look={p.look} className="size-9 shrink-0" />
                <span className="min-w-0 flex-1 truncate font-semibold">{p.name}</span>
                {!p.bot && <button className="btn btn-quiet px-2 py-1" title={t("For an empty battery: carry on with another phone")} aria-label={t("Other phone for {name}", { name: p.name })} aria-pressed={p === moving} onClick={() => setMover(p.id)}><span aria-hidden>📲</span></button>}
                <ConfirmButton className="btn-quiet px-2 py-1" confirm={t("Sure?")} onConfirm={() => queue(() => removePlayer(pin, p.id))}>{t("Remove")}<span className="sr-only"> {p.name}</span></ConfirmButton>
              </li>
            ))}
          </ul>
          <ErrorText>{error}</ErrorText>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn btn-main" onClick={() => setOpen(false)}>{t("Done")}</button>
            <button className="btn" disabled={busy} onClick={() => run(() => setLocked(pin, !locked))}>{locked ? t("Reopen the door") : t("Close the door")}</button>
          </div>
        </dialog>
      )}
    </>
  );
}
