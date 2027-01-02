"use client";
import { download } from "@/lib/download";
import { useT } from "@/lib/i18n";
import { device } from "@/lib/storage";
import { ConfirmButton, Notice } from "./ui";

/** What cannot be read can still be saved, before it makes room for a new start. */
export default function DamagedLibrary({ at }: { at: string }) {
  const t = useT();
  return (
    <Notice title={t("Your quizzes cannot be read")}>
      <p className="mb-5">{t("What this browser kept of them is damaged. Save that first: someone handy may get your questions out of it.")}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <button className="btn btn-main" onClick={() => download("otterquiz.txt", device.getItem(at) ?? "", "text/plain")}>{t("Save what is left")}</button>
        <ConfirmButton className="btn" confirm={t("Erase it and start again?")} onConfirm={() => { device.removeItem(at); location.reload(); }}>{t("Start again without them")}</ConfirmButton>
      </div>
    </Notice>
  );
}
