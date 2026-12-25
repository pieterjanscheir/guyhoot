"use client";
import { useEffect } from "react";

/** Keeps the screen on while a game is running. Browsers drop the lock when the tab hides, so ask again. */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    let asking = false;
    const request = async () => {
      if (document.visibilityState !== "visible" || asking || (lock && !lock.released)) return;
      asking = true;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (stopped) void next.release();
        else lock = next;
      } catch {
        /* Low battery or not allowed: the game works without it. */
      } finally {
        asking = false;
      }
    };
    void request();
    document.addEventListener("visibilitychange", request);
    // Some browsers only grant it right after a tap.
    document.addEventListener("click", request);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", request);
      document.removeEventListener("click", request);
      void lock?.release();
    };
  }, [active]);
}
