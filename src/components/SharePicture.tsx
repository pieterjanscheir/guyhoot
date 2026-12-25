"use client";
import { useRef } from "react";
import { Otter } from "@/components/Otter";
import { ErrorText, useAction } from "@/components/ui";
import { useLanguage, useT } from "@/lib/i18n";
import { NAME } from "@/lib/name";
import type { Look } from "@/lib/types";

/** Makes a picture of the result: to send from a phone, to save on a computer. */
export function SharePicture({ headline, best, title }: { headline: string; best: { look: Look; name: string; line: string; winner: boolean }[]; title: string }) {
  const t = useT();
  const language = useLanguage();
  const { run, error, busy } = useAction();
  const drawings = useRef<HTMLSpanElement>(null);
  const make = () => run(async () => {
    // Only now: few people need it, and a phone has enough to load.
    const [{ resultPicture }, { download }] = await Promise.all([import("@/components/result-picture"), import("@/lib/download")]);
    const svgs = drawings.current!.querySelectorAll("svg");
    const day = new Date().toLocaleDateString(language, { day: "numeric", month: "long", year: "numeric" });
    const blob = await resultPicture({ headline, best: best.map((b, i) => ({ ...b, drawing: svgs[i]! })), footer: `${title}, ${day}, ${NAME}` });
    const name = `${title} ${t("results")}.png`;
    const file = new File([blob], name, { type: blob.type });
    // On a computer the file is of more use than a menu of apps on the big screen.
    if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
      try {
        return await navigator.share({ files: [file] });
      } catch (e) {
        // Changed their mind.
        if ((e as Error).name === "AbortError") return;
      }
    }
    download(name, blob, blob.type);
  });
  return (
    <>
      <span hidden ref={drawings}>{best.map((b, i) => <Otter key={i} look={b.look} mood={b.winner ? "winner" : undefined} />)}</span>
      <button className="btn" disabled={busy} onClick={make}>{t("Picture of the result")}</button>
      <ErrorText>{error}</ErrorText>
    </>
  );
}
