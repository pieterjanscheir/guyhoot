"use client";
/**
 * Where someone sits in a game. The tab remembers it, so a refresh changes
 * nothing and two tabs can be two players. The browser remembers the last one
 * too, so a closed tab can be picked up again.
 */
import type { Look } from "./types";

const key = (pin: string) => `guyhoot:seat:${pin}`;
const LAST = "guyhoot:last-seat";

export const seatInTab = (pin: string) => sessionStorage.getItem(key(pin));

export function lastSeat(pin: string): string | null {
  const [lastPin, id] = (localStorage.getItem(LAST) ?? "").split(":");
  return lastPin === pin && id ? id : null;
}

export function takeSeat(pin: string, id: string) {
  sessionStorage.setItem(key(pin), id);
  localStorage.setItem(LAST, `${pin}:${id}`);
}

export function leaveSeat(pin: string) {
  const id = seatInTab(pin);
  sessionStorage.removeItem(key(pin));
  if (id && lastSeat(pin) === id) localStorage.removeItem(LAST);
}

const ME = "guyhoot:me";
type Me = { name: string; look: Look };

/** Name and owl for next time. They stay on this device. */
export const rememberMe = (me: Me) => localStorage.setItem(ME, JSON.stringify(me));

export function rememberedMe(): Me | null {
  const raw = localStorage.getItem(ME);
  return raw ? (JSON.parse(raw) as Me) : null;
}
