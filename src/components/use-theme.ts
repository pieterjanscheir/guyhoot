"use client";
import { useSyncExternalStore } from "react";
import { DARK, KEY, pickTheme, type Theme } from "@/lib/theme";
import { device } from "@/lib/storage";

const listeners = new Set<() => void>();

function subscribe(l: () => void) {
  const system = matchMedia(DARK);
  listeners.add(l);
  window.addEventListener("storage", l);
  system.addEventListener("change", l);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", l);
    system.removeEventListener("change", l);
  };
}

/** Undefined until the page has woken up. */
export const useTheme = (): Theme | undefined =>
  useSyncExternalStore(subscribe, () => pickTheme(device.getItem(KEY), matchMedia(DARK).matches), () => undefined);

/** Going back to what the device likes also follows it again from then on. */
export function chooseTheme(theme: Theme) {
  if (pickTheme(null, matchMedia(DARK).matches) === theme) device.removeItem(KEY);
  else device.setItem(KEY, theme);
  listeners.forEach((l) => l());
}
