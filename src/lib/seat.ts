"use client";
/**
 * Where someone sits in a game. The tab remembers it, so a refresh changes
 * nothing and two tabs can be two players. The browser remembers the last one
 * too, so a closed tab can be picked up again.
 */
import { newId } from "./ids";
import type { Look } from "./types";

const key = (pin: string) => `guyhoot:seat:${pin}`;
const LAST = "guyhoot:last-seat";

/** Remembering is a bonus: a full storage must not keep anyone out of a game. */
function remember(storage: Storage, name: string, value: string) {
  try {
    storage.setItem(name, value);
  } catch {
    /* Then a refresh asks for a name again. */
  }
}

export const seatInTab = (pin: string) => sessionStorage.getItem(key(pin));

export function lastSeat(pin: string): string | null {
  const [lastPin, id] = (localStorage.getItem(LAST) ?? "").split(":");
  return lastPin === pin && id ? id : null;
}

export function takeSeat(pin: string, id: string) {
  remember(sessionStorage, key(pin), id);
  remember(localStorage, LAST, `${pin}:${id}`);
}

/** The host can hand someone's seat to another phone. Its code comes in the address, which keeps no trace of it. */
export function offeredSeat(): string | null {
  const id = /^#([0-9a-f]{24})$/.exec(location.hash)?.[1];
  if (!id) return null;
  // Next keeps its own state there; without it the Back button breaks.
  history.replaceState(history.state, "", location.pathname);
  return id;
}

export function leaveSeat(pin: string) {
  const id = seatInTab(pin);
  sessionStorage.removeItem(key(pin));
  if (id && lastSeat(pin) === id) localStorage.removeItem(LAST);
}

/** A secret that is made once and then stays in this browser. */
function lasting(name: string): string {
  const known = localStorage.getItem(name);
  if (known) return known;
  const id = newId();
  remember(localStorage, name, id);
  return id;
}

/** Who this browser is on the lists of shared quizzes. */
export const thisBrowser = (): string => lasting("guyhoot:player");

/** What this phone moves games on with, once a host has let it. */
export const remoteKey = (): string => lasting("guyhoot:remote");

const ME = "guyhoot:me";
type Me = { name: string; look: Look };

/** Name and otter for next time. They stay on this device. */
export const rememberMe = (me: Me) => remember(localStorage, ME, JSON.stringify(me));

export function rememberedMe(): Me | null {
  const raw = localStorage.getItem(ME);
  return raw ? (JSON.parse(raw) as Me) : null;
}
