"use client";
/**
 * Where someone sits in a game. The tab remembers it, so a refresh changes
 * nothing and two tabs can be two players. The browser remembers the last one
 * too, so a closed tab can be picked up again.
 */
import { newId } from "./ids";
import { device, parsed, tab } from "./storage";
import type { Look } from "./types";

const key = (pin: string) => `guyhoot:seat:${pin}`;
const LAST = "guyhoot:last-seat";

export const seatInTab = (pin: string) => tab.getItem(key(pin));

export function lastSeat(pin: string): string | null {
  const [lastPin, id] = (device.getItem(LAST) ?? "").split(":");
  return lastPin === pin && id ? id : null;
}

export function takeSeat(pin: string, id: string) {
  tab.setItem(key(pin), id);
  device.setItem(LAST, `${pin}:${id}:${Date.now()}`);
}

/** The game this browser took a seat in this evening, for who ended up on the front page. */
export function lastGame(now: number): string | null {
  const [pin, , at] = (device.getItem(LAST) ?? "").split(":");
  return pin && now - Number(at) < 6 * 3_600_000 ? pin : null;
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
  tab.removeItem(key(pin));
  if (id && lastSeat(pin) === id) device.removeItem(LAST);
}

/** A secret that is made once and then stays in this browser. */
function lasting(name: string): string {
  const known = device.getItem(name);
  if (known) return known;
  const id = newId();
  device.setItem(name, id);
  return id;
}

/** Who this browser is on the lists of shared quizzes. */
export const thisBrowser = (): string => lasting("guyhoot:player");

/** What this phone moves games on with, once a host has let it. */
export const remoteKey = (): string => lasting("guyhoot:remote");

const ME = "guyhoot:me";
type Me = { name: string; look: Look };

/** Name and otter for next time. They stay on this device. */
export const rememberMe = (me: Me) => device.setItem(ME, JSON.stringify(me));

export function rememberedMe(): Me | null {
  const me = parsed<Me>(device.getItem(ME));
  return typeof me?.name === "string" && [me.look?.body, me.look?.eyes, me.look?.hat].every(Number.isInteger) ? me : null;
}
