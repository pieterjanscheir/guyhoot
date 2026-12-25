"use client";
import { useT } from "@/lib/i18n";
import { useEffect, useState } from "react";
import { VERSION } from "@/lib/version";

const PATIENCE_MS = 5 * 60 * 1000;

/**
 * Offers a reload when a newer version went live while this tab was open. Looks
 * only when someone comes back to the tab. Not used during a round: nobody
 * wants to reload with ten seconds on the clock.
 */
export function NewVersion() {
  const t = useT();
  const [old, setOld] = useState(false);
  useEffect(() => {
    let looked = Date.now();
    const look = async () => {
      if (document.visibilityState === "hidden" || Date.now() - looked < PATIENCE_MS) return;
      looked = Date.now();
      try {
        const response = await fetch("/version", { cache: "no-store" });
        if (response.ok && (await response.text()) !== VERSION) setOld(true);
      } catch {
        // Offline. Next time, then.
      }
    };
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, []);
  if (!old) return null;
  return (
    <p role="status" className="fixed inset-x-4 bottom-4 z-20 mx-auto flex max-w-md items-center justify-between gap-4 rounded-xl bg-amber px-4 py-3 font-bold text-bark">
      {t("There is a newer version of this page.")}
      <button className="btn min-h-10 shrink-0 text-paper" onClick={() => location.reload()}>{t("Reload")}</button>
    </p>
  );
}
