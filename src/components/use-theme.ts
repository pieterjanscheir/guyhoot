"use client";
import { useSyncExternalStore } from "react";
import { DARK, KEY, pickTheme, type Theme } from "@/lib/theme";

const listeners = new Set<() => void>();

function subscribe(l: () => void) {
  const device = matchMedia(DARK);
  listeners.add(l);
  window.addEventListener("storage", l);
  device.addEventListener("change", l);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", l);
    device.removeEventListener("change", l);
  };
}

/** Undefined until the page has woken up. */
export const useTheme = (): Theme | undefined =>
  useSyncExternalStore(subscribe, () => pickTheme(localStorage.getItem(KEY), matchMedia(DARK).matches), () => undefined);

/** Going back to what the device likes also follows it again from then on. */
export function chooseTheme(theme: Theme) {
  if (pickTheme(null, matchMedia(DARK).matches) === theme) localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, theme);
  listeners.forEach((l) => l());
}
