"use client";
import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import { ErrorText, showModal, useAction } from "@/components/ui";
import { dropRemote, inviteRemote, withdrawRemote } from "@/lib/backend";
import { useT } from "@/lib/i18n";
import type { Game } from "@/lib/types";
import { Icon } from "./Icon";

/** Makes the host's own phone the remote control. The code works once, as players can see it too. */
export function RemoteControl({ game }: { game: Game }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const { run, error, busy } = useAction();
  const { pin, remote, remoteCode } = game;
  const show = () => {
    setOpen(true);
    if (!remote) void run(() => inviteRemote(pin));
  };
  const close = () => {
    setOpen(false);
    // An invitation nobody looks at any more must not stay open.
    if (!remote) void run(() => withdrawRemote(pin));
  };
  const link = `${location.origin}/remote/${pin}#${remoteCode}`;
  return (
    <>
      <Icon name={t("Remote control")} on={!!remote} onClick={show}>📱</Icon>
      {open && (
        <dialog ref={showModal} onClose={close} aria-label={t("Remote control")} className="m-auto w-[min(34rem,94vw)] rounded-2xl bg-pine p-5 text-ink backdrop:bg-black/60">
          <h2 className="text-2xl font-bold">{t("Remote control")}</h2>
          {remote ? (
            <p role="status" className="mt-2 text-lg">{t("Your phone is connected. It shows every question with its answer, and moves the game on.")}</p>
          ) : (
            <>
              <p className="mt-2 text-lg">{t("Scan this with your own phone, before a player does: whoever is first sees the answers. The code works once.")}</p>
              {remoteCode && (
                <a href={link} target="_blank" rel="noreferrer" aria-label={t("Open the remote control in a new tab")} className="mx-auto mt-4 block w-fit rounded-2xl bg-paper p-5">
                  <QRCodeSVG className="size-64 max-w-full" aria-label={t("QR code for the remote control")} value={link} bgColor="#fff3e0" fgColor="#4a2f26" />
                </a>
              )}
            </>
          )}
          <ErrorText>{error}</ErrorText>
          <div className="mt-5 flex flex-wrap gap-2">
            <button className="btn btn-main" onClick={close}>{remote ? t("Done") : t("Cancel")}</button>
            {remote && <button className="btn" disabled={busy} onClick={() => run(async () => { await dropRemote(pin); setOpen(false); })}>{t("Disconnect the phone")}</button>}
          </div>
        </dialog>
      )}
    </>
  );
}
