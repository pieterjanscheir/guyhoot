import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { lastGame, lastSeat, leaveSeat, offeredSeat, rememberedMe, rememberMe, remoteKey, seatInTab, takeSeat, thisBrowser } from "./seat";

const storage = (kept: Record<string, string> = {}) => ({
  kept,
  getItem: (key: string) => kept[key] ?? null,
  setItem: (key: string, value: string) => { kept[key] = value; },
  removeItem: (key: string) => { delete kept[key]; },
});
let browser = storage();
let tab = storage();
beforeEach(() => {
  browser = storage();
  tab = storage();
  vi.stubGlobal("localStorage", browser);
  vi.stubGlobal("sessionStorage", tab);
});
afterEach(() => vi.unstubAllGlobals());

const me = { name: "Ann", look: { body: 1, eyes: 2, hat: 3 } };

it("keeps the names of what is stored, or every phone would forget who it is", () => {
  takeSeat("123456", "ann");
  rememberMe(me);
  const ids = [thisBrowser(), remoteKey()];
  expect(browser.kept).toEqual({ "guyhoot:last-seat": expect.stringMatching(/^123456:ann:\d{13}$/), "guyhoot:me": JSON.stringify(me), "guyhoot:player": ids[0], "guyhoot:remote": ids[1] });
  expect(tab.kept).toEqual({ "guyhoot:seat:123456": "ann" });
  expect(ids[0]).toMatch(/^[0-9a-f]{24}$/);
  expect(ids[0]).not.toBe(ids[1]);
  expect([thisBrowser(), remoteKey()]).toEqual(ids);
  expect(rememberedMe()).toEqual(me);
});

it("remembers the last seat, of that game only", () => {
  expect([seatInTab("123456"), lastSeat("123456"), lastSeat(""), rememberedMe()]).toEqual([null, null, null, null]);
  takeSeat("123456", "ann");
  expect([seatInTab("123456"), lastSeat("123456"), lastSeat("654321")]).toEqual(["ann", "ann", null]);
  leaveSeat("654321");
  expect(lastSeat("123456")).toBe("ann");
  leaveSeat("123456");
  expect([seatInTab("123456"), lastSeat("123456")]).toEqual([null, null]);
});

it("leaves the seat another tab took alone", () => {
  takeSeat("123456", "ann");
  browser.setItem("guyhoot:last-seat", "123456:bo");
  leaveSeat("123456");
  expect(lastSeat("123456")).toBe("bo");
});

it("takes no half otter", () => {
  for (const damaged of [{ name: "Ann", look: { body: 1 } }, { name: 1, look: me.look }, { name: "Ann" }, null]) {
    browser.setItem("guyhoot:me", JSON.stringify(damaged));
    expect(rememberedMe()).toBeNull();
  }
});

it("does not keep anyone out when the storage is full", () => {
  browser.setItem = tab.setItem = () => { throw new Error("full"); };
  expect(() => takeSeat("123456", "ann")).not.toThrow();
  expect(thisBrowser()).toMatch(/^[0-9a-f]{24}$/);
});

it("takes a seat from the address once, and wipes it out", () => {
  const replaced: unknown[][] = [];
  const at = (hash: string) => vi.stubGlobal("location", { hash, pathname: "/play/123456" });
  vi.stubGlobal("history", { state: { next: 1 }, replaceState: (...args: unknown[]) => replaced.push(args) });
  const id = "0123456789abcdef01234567";
  for (const other of ["", `#${id}0`, `#x${id}`, `#${id.slice(1)}`, `#${id.toUpperCase()}`, id]) {
    at(other);
    expect(offeredSeat(), other).toBeNull();
  }
  expect(replaced).toEqual([]);
  at(`#${id}`);
  expect(offeredSeat()).toBe(id);
  // With the state of the page itself, or going back would break.
  expect(replaced).toEqual([[{ next: 1 }, "", "/play/123456"]]);
});

it("knows the way back to the game of this evening", () => {
  leaveSeat("123456");
  takeSeat("123456", "ann");
  const now = Date.now();
  expect([lastGame(now), lastGame(now + 5 * 3_600_000), lastGame(now + 7 * 3_600_000)]).toEqual(["123456", "123456", null]);
  leaveSeat("123456");
  expect(lastGame(now)).toBeNull();
});
