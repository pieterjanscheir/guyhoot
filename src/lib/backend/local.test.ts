import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Game, Quiz } from "../types";
import { lastSeat, leaveSeat, rememberedMe, rememberMe, seatInTab, takeSeat } from "../seat";
import * as local from "./local";

/** Enough of a browser: keys are enumerable, as `Object.keys(localStorage)` needs. */
class FakeStorage {
  [key: string]: unknown;
  constructor() {
    const hide = (name: string, value: unknown) => Object.defineProperty(this, name, { value, enumerable: false, configurable: true });
    hide("getItem", (key: string) => (Object.hasOwn(this, key) ? this[key] : null));
    hide("setItem", (key: string, value: string) => { this[key] = String(value); });
    hide("removeItem", (key: string) => { delete this[key]; });
  }
}

const look = { body: 0, eyes: 0, hat: 0 };
const game = (pin: string) => JSON.parse(localStorage.getItem(`guyhoot:game:${pin}`)!) as Game;
const quizzes = () => JSON.parse(localStorage.getItem("guyhoot:quizzes")!) as Quiz[];
const step = (pin: string) => local.advanceGame(pin, game(pin));

beforeEach(() => {
  vi.stubGlobal("localStorage", new FakeStorage());
  vi.stubGlobal("sessionStorage", new FakeStorage());
  vi.stubGlobal("navigator", { languages: ["en"],});
});

it("does not write over a library it cannot read", async () => {
  localStorage.setItem("guyhoot:quizzes", '[{"id":"mine","ti');
  const quiz = { id: "new", title: "New", emoji: "", description: "", questions: [], createdAt: 1, updatedAt: 1 } as unknown as Quiz;
  await expect(local.saveQuiz(quiz)).rejects.toThrow(/damaged/);
  await expect(local.createGame("mine")).rejects.toThrow(/damaged/);
  expect(localStorage.getItem("guyhoot:quizzes")).toBe('[{"id":"mine","ti');
});

it("says so when a browser may not remember anything", async () => {
  vi.stubGlobal("localStorage", new Proxy({}, { get: () => { throw new Error("SecurityError"); } }));
  await expect(local.createGame("sample-belgium")).rejects.toThrow("This browser may not remember anything");
});

describe("a game in this browser", () => {
  it("asks afterwards how it was", async () => {
    const pin = await local.createGame("sample-belgium");
    const ann = await local.joinGame(pin, { name: "Ann", look });
    const stored = () => JSON.parse(localStorage.getItem(`guyhoot:opinions:${pin}`) ?? "null");
    await local.giveOpinion(pin, ann, 1);
    expect(stored()).toBeNull();
    await step(pin);
    await local.endGame(pin);
    await local.giveOpinion(pin, "nobody", 1);
    await local.giveOpinion(pin, ann, 9);
    expect(stored()).toBeNull();
    await local.giveOpinion(pin, ann, 1);
    await local.giveOpinion(pin, ann, 0);
    expect(stored()).toEqual({ [ann]: 0 });
    localStorage.setItem(`guyhoot:game:${pin}`, JSON.stringify({ ...game(pin), createdAt: 0 }));
    await local.createGame("sample-belgium");
    expect(stored()).toBeNull();
  });

  it("keeps reactions next to the game, and forgets both after a day", async () => {
    const pin = await local.createGame("sample-belgium");
    const ann = await local.joinGame(pin, { name: "Ann", look });
    const stored = () => JSON.parse(localStorage.getItem(`guyhoot:cheers:${pin}`) ?? "null");
    await local.sendCheer(pin, "nobody", 1);
    expect(stored()).toBeNull();
    await local.sendCheer(pin, ann, 1);
    await local.sendCheer(pin, ann, 2);
    expect(stored()).toMatchObject({ [ann]: { kind: 1 } });
    localStorage.setItem(`guyhoot:game:${pin}`, JSON.stringify({ ...game(pin), createdAt: 0 }));
    await local.createGame("sample-belgium");
    expect(stored()).toBeNull();
    expect(localStorage.getItem(`guyhoot:game:${pin}`)).toBeNull();
  });

  it("makes room for a new game with the pictures of those that are over", async () => {
    const image = `data:image/jpeg;base64,${"A".repeat(50_000)}`;
    const quiz = (await import("../ready-made")).startQuizzes("en")[0]!;
    const base = { ...quiz.questions.find((q) => q.type === "choice")!, image, clip: "data:audio/mpeg;base64,AAAA" };
    localStorage.setItem("guyhoot:quizzes", JSON.stringify([{ ...quiz, id: "heavy", questions: [{ ...base, options: base.options.map((o) => ({ ...o, image: "data:image/png;base64,AAAA" })) }] }]));
    let limit = 125_000;
    const store = localStorage.setItem.bind(localStorage);
    const size = () => Object.values(localStorage).join("").length;
    Object.defineProperty(localStorage, "setItem", { value: (key: string, value: string) => {
      if (size() - (localStorage.getItem(key)?.length ?? 0) + value.length > limit) throw new Error("full");
      store(key, value);
    } });
    const left = await local.createGame("heavy");
    // Not when that would not be enough: then both would be gone.
    const stored = localStorage.getItem("guyhoot:quizzes")!;
    localStorage.removeItem("guyhoot:quizzes");
    limit = 1_000_000;
    localStorage.setItem("guyhoot:quizzes", stored.replace(image, image + "A".repeat(70_000)));
    limit = size() + 1000;
    await expect(local.createGame("heavy")).rejects.toThrow(/storage is full/);
    expect(game(left).phase).toBe("lobby");
    localStorage.setItem("guyhoot:quizzes", stored);
    limit = 125_000;
    // Nobody came in there, so it makes way.
    const first = await local.createGame("heavy");
    expect(localStorage.getItem(`guyhoot:game:${left}`)).toBeNull();
    await local.joinGame(first, { name: "Ann", look });
    // One that is still going on keeps everything.
    await expect(local.createGame("heavy")).rejects.toThrow(/storage is full/);
    expect(game(first).quiz.questions[0]).toMatchObject({ image });
    await step(first);
    await local.endGame(first);
    const second = await local.createGame("heavy");
    expect(game(second).quiz.questions[0]).toMatchObject({ image, clip: base.clip });
    expect(JSON.stringify(game(first))).not.toContain("data:");
    expect(game(first)).toMatchObject({ phase: "finished", players: { [Object.keys(game(first).players)[0]!]: { name: "Ann" } } });
  });

  it("plays from the lobby to the end", async () => {
    const pin = await local.createGame("sample-belgium");
    expect(pin).toMatch(/^\d{6}$/);
    const ann = await local.joinGame(pin, { name: "Ann", look });
    await local.setTeams(pin, 2);
    await local.pickTeam(pin, ann, 1);
    await local.shuffleGame(pin);
    await local.setLocked(pin, true);
    await expect(local.joinGame(pin, { name: "Bo", look })).rejects.toThrow(/door/);
    await step(pin);
    await step(pin);
    const q = game(pin).quiz.questions[0]!;
    await local.answerQuestion(pin, ann, { questionId: q.id, choices: q.correct, text: q.accepted[0] ?? String(q.target ?? ""), bigHoot: false });
    expect(game(pin)).toMatchObject({ phase: "reveal", players: { [ann]: { team: 1, correctCount: 1 } } });
    await local.setAuto(pin, true);
    expect(game(pin).phaseEndsAt).not.toBeNull();
    await local.endGame(pin);
    expect(game(pin).phase).toBe("finished");
    // The result stands.
    await local.removePlayer(pin, ann);
    expect(Object.keys(game(pin).players)).toEqual([ann]);
  });

  it("ignores the second of two clicks", async () => {
    const pin = await local.createGame("sample-belgium");
    await local.joinGame(pin, { name: "Ann", look });
    const from = game(pin);
    await Promise.all([local.advanceGame(pin, from), local.advanceGame(pin, from)]);
    expect(game(pin).phase).toBe("ready");
  });

  it("points waiting players to the next game, but not after a stale click", async () => {
    const first = await local.createGame("sample-belgium");
    await local.joinGame(first, { name: "Ann", look });
    const lobby = game(first);
    await new Promise((resolve) => setTimeout(resolve, 2)); // Never two games in one millisecond.
    const second = await local.createGame("sample-winter");
    expect(game(first).nextPin).toBe(second);
    await step(first);
    expect(game(first).nextPin).toBeUndefined();
    await local.joinGame(second, { name: "Bo", look });
    await local.advanceGame(first, lobby);
    expect(game(second).nextPin).toBeUndefined();
    await local.endGame(first);
    expect(game(first).nextPin).toBe(second);
  });

  it("sends players to the lobby the host has open, also an older one", async () => {
    const lobby = await local.createGame("sample-belgium");
    const running = await local.createGame("sample-winter");
    await local.joinGame(running, { name: "Ann", look });
    await local.endGame(running, undefined, "000000");
    expect(game(running).nextPin).toBeUndefined();
    await local.endGame(running, undefined, lobby);
    expect(game(running).nextPin).toBe(lobby);
  });

  it("clears games older than a day and explains a wrong PIN", async () => {
    vi.useFakeTimers();
    try {
      const old = await local.createGame("sample-belgium");
      vi.advanceTimersByTime(25 * 60 * 60 * 1000);
      await local.createGame("sample-belgium");
      await expect(local.joinGame(old, { name: "Ann", look })).rejects.toThrow("No game with that PIN.");
    } finally {
      vi.useRealTimers();
    }
    await expect(local.createGame("gone")).rejects.toThrow(/no longer exists/);
  });
});

describe("quizzes in this browser", () => {
  it("refuses an edit that started from an older version", async () => {
    const pin = await local.createGame("sample-belgium");
    const { quiz } = game(pin);
    const first = await local.saveQuiz({ ...quiz, title: "One" }, quiz.updatedAt);
    await expect(local.saveQuiz({ ...quiz, title: "Two" }, quiz.updatedAt)).rejects.toThrow(/another device/);
    const second = await local.saveQuiz({ ...quiz, title: "Three" }, first);
    expect(second).toBeGreaterThan(first);
    expect(quizzes().filter((q) => q.id === quiz.id).map((q) => q.title)).toEqual(["Three"]);
    await local.deleteQuiz(quiz.id);
    expect(quizzes().some((q) => q.id === quiz.id)).toBe(false);
  });

  it("says so when the storage is full", async () => {
    vi.stubGlobal("localStorage", Object.assign(Object.create({ getItem: () => null, setItem: () => { throw new Error("QuotaExceededError"); } })));
    await expect(local.createGame("sample-belgium")).rejects.toThrow(/storage is full/);
  });
});

describe("a seat", () => {
  it("is kept per game, and leaving one game keeps the seat in another", () => {
    takeSeat("111111", "ann");
    expect([seatInTab("111111"), lastSeat("111111"), lastSeat("222222")]).toEqual(["ann", "ann", null]);
    takeSeat("222222", "ann2");
    leaveSeat("111111");
    expect([seatInTab("111111"), lastSeat("222222")]).toEqual([null, "ann2"]);
    leaveSeat("222222");
    expect(lastSeat("222222")).toBeNull();
  });
  it("remembers a name and owl", () => {
    expect(rememberedMe()).toBeNull();
    rememberMe({ name: "Ann", look });
    expect(rememberedMe()).toEqual({ name: "Ann", look });
    for (const damaged of ["{", "null", "{\"name\":\"Ann\"}", "{\"name\":\"Ann\",\"look\":{\"body\":1}}", "{\"name\":1,\"look\":{\"body\":1,\"eyes\":1,\"hat\":1}}"]) {
      localStorage.setItem("guyhoot:me", damaged);
      expect(rememberedMe(), damaged).toBeNull();
    }
  });
  it("does not need room in the storage", () => {
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => { throw new Error("full"); } });
    takeSeat("111111", "ann");
    rememberMe({ name: "Ann", look });
    expect(seatInTab("111111")).toBe("ann");
    // Until the page closes.
    expect(rememberedMe()?.name).toBe("Ann");
  });
});

it("shares a quiz under one link, until it stops", async () => {
  const shares = () => JSON.parse(localStorage.getItem("guyhoot:shares")!) as Record<string, string>;
  const link = await local.shareQuiz("sample-belgium");
  expect(await local.shareQuiz("sample-belgium")).toBe(link);
  const other = await local.shareQuiz("sample-winter");
  await local.deleteQuiz("sample-belgium");
  expect(shares()).toEqual({ [other]: "sample-winter" });
  await local.adoptQuiz({ ...(await import("../samples")).sampleQuizzes[0]!, id: "copy" });
  expect(quizzes()).toHaveLength(3);
});

it("gives a running question more time, once", async () => {
  const pin = await local.createGame("sample-belgium");
  await local.joinGame(pin, { name: "Ann", look });
  await step(pin);
  await step(pin);
  const { phaseEndsAt } = game(pin);
  await local.extendQuestion(pin, 0);
  await local.extendQuestion(pin, 1);
  expect(game(pin).phaseEndsAt).toBe(phaseEndsAt! + 10_000);
});

describe("the host's phone", () => {
  it("lets in whoever has the code, once, for every game of the evening", async () => {
    const pin = await local.createGame("sample-belgium");
    await new Promise((resolve) => setTimeout(resolve, 2));
    const prepared = await local.createGame("sample-winter");
    await expect(local.claimRemote(pin, "c".repeat(24))).rejects.toThrow(/does not work/);
    await local.inviteRemote(pin);
    await local.claimRemote(pin, game(pin).remoteCode!);
    const { remote, remoteCode } = game(pin);
    expect([remote?.length, remoteCode, game(prepared).remote]).toEqual([24, undefined, remote]);
    await new Promise((resolve) => setTimeout(resolve, 2));
    const later = await local.createGame("sample-web");
    expect(game(later).remote).toBe(remote);
    await local.endGame(later);
    await local.dropRemote(prepared);
    expect([pin, prepared, later].map((one) => game(one).remote)).toEqual([undefined, undefined, undefined]);
    await expect(local.claimRemote(later, "c".repeat(24))).rejects.toThrow(/does not work/);
    await local.inviteRemote(pin);
    await local.withdrawRemote(pin);
    expect(game(pin).remoteCode).toBeUndefined();
  });
});

describe("scores under a shared quiz", () => {
  it("keeps the best try of this browser until sharing stops", async () => {
    const share = await local.shareQuiz("sample-belgium");
    const stored = () => JSON.parse(localStorage.getItem(`guyhoot:scores:${share}`) ?? "null");
    await expect(local.saveScore("nope", { name: "Ann", look, right: 1, total: 7 })).rejects.toThrow(/not shared/);
    await expect(local.saveScore(share, { name: "Ann", look, right: 8, total: 7 })).rejects.toThrow(/cannot be right/);
    await local.saveScore(share, { name: "Ann", look, right: 5, total: 7 });
    await local.saveScore(share, { name: "Ann", look, right: 4, total: 7 });
    expect(stored()).toMatchObject([{ name: "Ann", right: 5 }]);
    await expect(local.setCloses("sample-winter", null)).rejects.toThrow(/not shared/);
    await expect(local.setCloses("sample-belgium", 1)).rejects.toThrow(/next month/);
    await local.setCloses("sample-belgium", Date.now() + 5);
    await new Promise((resolve) => setTimeout(resolve, 10));
    await expect(local.saveScore(share, { name: "Ann", look, right: 6, total: 7 })).rejects.toThrow(/closed/);
    await local.setCloses("sample-belgium", null);
    await local.saveScore(share, { name: "Ann", look, right: 6, total: 7 });
    expect(stored()).toMatchObject([{ name: "Ann", right: 6 }]);
    await local.setCloses("sample-belgium", Date.now() + 5000);
    await local.unshareQuiz("sample-belgium");
    expect(stored()).toBeNull();
    expect(localStorage.getItem(`guyhoot:closes:${share}`)).toBeNull();
  });
});

it("switches the speed bonus off, and gives more time", async () => {
  const pin = await local.createGame("sample-belgium");
  await local.joinGame(pin, { name: "Ann", look });
  await local.setCalm(pin, true);
  await local.setRoomy(pin, true);
  await step(pin);
  await step(pin);
  const before = game(pin).phaseEndsAt!;
  await local.extendQuestion(pin, 0);
  expect(game(pin)).toMatchObject({ calm: true, roomy: true, phase: "question" });
  expect(game(pin).phaseEndsAt).toBeGreaterThan(before);
});
