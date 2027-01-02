/// <reference types="vite/client" />
// @vitest-environment edge-runtime
/** Small things that mutation testing found nobody would have missed. */
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GRACE_MS, RECENT_GAMES, together } from "../src/lib/engine";
import { api, internal } from "./_generated/api";
import "./games"; // Now and not in the first test, so mutation testing sees who uses what.
import "./quizzes";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.ts", "./**/*.js", "!./**/*.test.ts", "!./**/*.d.ts"]);
const owner = "o".repeat(48);
const look = { body: 0, eyes: 0, hat: 0 };
const [ann, bo] = ["a".repeat(24), "b".repeat(24)] as const;
const key = "f".repeat(24);
const code = "c".repeat(24);
const HOUR = 60 * 60 * 1000;

beforeEach(() => void vi.useFakeTimers());
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

async function setup() {
  const t = convexTest(schema, modules);
  await t.mutation(api.quizzes.seed, { owner });
  const create = () => t.mutation(api.games.create, { owner, quizId: "sample-belgium" });
  const pin = await create();
  const join = (id: string, name: string, to = pin) => t.mutation(api.games.join, { pin: to, id, name, look });
  await join(ann, "Ann");
  await join(bo, "Bo");
  const game = async (of = pin) => (await t.query(api.games.host, { owner, pin: of }))!;
  const next = async (of = pin) => {
    const { phase, index } = await game(of);
    await t.mutation(api.games.advance, { owner, pin: of, from: { phase, index } });
  };
  const settle = async (ms = 0) => {
    // convex-test pins its clock up to a few ms ahead of the fake one.
    await vi.advanceTimersByTimeAsync(ms + 10);
    await t.finishInProgressScheduledFunctions();
  };
  const say = (playerId: string, choice: string, bigHoot = false) =>
    t.mutation(api.games.answer, { pin, playerId, questionId: "b1", choices: [choice], text: "", bigHoot });
  const see = async (playerId: string, of = pin) => (await t.query(api.games.play, { pin: of, playerId }))!;
  const quiz = (await t.query(api.quizzes.get, { owner, id: "sample-belgium" }))!;
  return { t, pin, create, join, game, next, settle, say, see, quiz };
}

describe("a phone", () => {
  it("knows its place among everyone, on every screen that shows one", async () => {
    const { t, pin, next, settle, say, see, join } = await setup();
    await t.mutation(api.games.setTeams, { owner, pin, teams: 2 });
    expect((await see(ann)).teams.map((x) => x.players)).toEqual([1, 1]);
    await next(); await next();
    await say(ann, "a");
    await say(bo, "c");
    await settle();
    expect(await see(ann)).toMatchObject({ phase: "reveal", playerCount: 2, me: { rank: 2 }, ahead: { name: "Bo" } });
    await next();
    expect(await see(ann)).toMatchObject({ phase: "standings", playerCount: 2, me: { rank: 2 } });
    await t.mutation(api.games.end, { owner, pin });
    expect(await see(ann)).toMatchObject({ phase: "finished", playerCount: 2, me: { rank: 2 } });
    await expect(join("d".repeat(24), "Dee")).rejects.toThrow();
  });

  it("does not reload for the others while everyone thinks", async () => {
    const { next, see } = await setup();
    // It is told of nobody else, so nothing it watches changes when they answer.
    expect((await see(ann)).playerCount).toBe(1);
    await next();
    expect((await see(ann)).playerCount).toBe(1);
    await next();
    expect((await see(ann)).playerCount).toBe(1);
  });

  it("keeps its first answer, and one Big Hoot", async () => {
    const { game, next, say, see } = await setup();
    await next(); await next();
    await say(ann, "a", true);
    await say(ann, "c", true);
    expect((await game()).answers.b1![ann]).toMatchObject({ choices: ["a"], bigHoot: true });
    expect((await see(ann)).me.bigHootAvailable).toBe(false);
    expect((await see(bo)).me.bigHootAvailable).toBe(true);
  });

  it("is told what is wrong with a PIN, and sees nothing of a game that is not there", async () => {
    const { t, join } = await setup();
    await expect(join(ann, "Ann", "000000")).rejects.toThrow(/No game with that PIN/);
    expect(await t.query(api.games.play, { pin: "000000", playerId: ann })).toBeNull();
    expect(await t.query(api.games.review, { pin: "000000", playerId: ann })).toEqual([]);
  });

  it("needs an id of exactly the right shape", async () => {
    const { t, pin, join, quiz } = await setup();
    await t.mutation(api.quizzes.share, { owner, id: quiz.id, proposal: code });
    for (const id of [`$${ann}`, `${ann}$`, ann.slice(1)]) {
      await expect(join(id, "Eve"), id).rejects.toThrow(/joining again/);
      await expect(t.mutation(api.games.inviteRemote, { owner, pin, code: id }), id).rejects.toThrow(/Try again/);
      await expect(t.mutation(api.quizzes.addScore, { share: code, player: id, name: "Eve", look, right: 1, total: 2 }), id).rejects.toThrow(/cannot be right/);
      await expect(t.mutation(api.quizzes.share, { owner, id: "sample-web", proposal: id }), id).rejects.toThrow(/sharing again/);
    }
  });

  it("is not pointed to a game it can no longer join, but keeps the rest of its screen", async () => {
    const { t, pin, create, see, next, settle } = await setup();
    await next();
    await t.mutation(api.games.end, { owner, pin });
    await settle();
    const later = await create();
    expect((await see(ann)).nextPin).toBe(later);
    await t.mutation(api.games.end, { owner, pin: later });
    expect(await see(ann)).toMatchObject({ phase: "finished", me: { name: "Ann" } });
    expect((await see(ann)).nextPin).toBeUndefined();
  });
});

describe("the clock", () => {
  it("tells the time", async () => {
    const { t } = await setup();
    expect(Math.abs((await t.mutation(api.games.clock, {})) - Date.now())).toBeLessThan(50);
  });

  it("still takes an answer that was on its way when time ran out", async () => {
    const { game, next, settle, say } = await setup();
    await next(); await next();
    const { phaseEndsAt } = await game();
    await settle(phaseEndsAt! - Date.now() + GRACE_MS - 100);
    expect((await game()).phase).toBe("question");
    await say(ann, "c");
    await settle(150);
    expect(await game()).toMatchObject({ phase: "reveal", answers: { b1: { [ann]: { correct: true } } } });
  });

  it("ignores a click meant for an earlier question", async () => {
    const { t, pin, game, next } = await setup();
    for (let i = 0; i < 5; i++) await next();
    expect(await game()).toMatchObject({ phase: "ready", index: 1 });
    await t.mutation(api.games.advance, { owner, pin, from: { phase: "ready", index: 0 } });
    expect((await game()).phase).toBe("ready");
  });

  it("does not stall when the server calls a moment too early", async () => {
    const { t, pin, game, next } = await setup();
    await next(); await next();
    const id = await t.run(async (ctx) => (await ctx.db.query("games").withIndex("by_pin", (q) => q.eq("pin", pin)).unique())!._id);
    await t.mutation(internal.games.tick, { game: id, endsAt: (await game()).phaseEndsAt! });
    expect((await game()).phase).toBe("reveal");
  });

  it("gives no extra time to another question", async () => {
    const { t, pin, game, next } = await setup();
    await next(); await next();
    const before = await game();
    await t.mutation(api.games.extend, { owner, pin, index: 3 });
    expect(await game()).toEqual(before);
  });

  it("does nothing for a game that is gone", async () => {
    const { t, pin } = await setup();
    const id = await t.run(async (ctx) => (await ctx.db.query("games").withIndex("by_pin", (q) => q.eq("pin", pin)).unique())!._id);
    await t.run((ctx) => ctx.db.delete(id));
    await t.mutation(internal.games.tick, { game: id, endsAt: 1 });
    await t.mutation(internal.games.closeIfDone, { game: id, question: "b1" });
    await t.mutation(internal.games.cleanUp, {});
    expect(await t.query(api.games.exists, { pin })).toBe(false);
  });
});

describe("the host", () => {
  it("gets a PIN of six digits that nobody else has", async () => {
    const { pin, create } = await setup();
    const at = (Number(pin) - 100_000 + 0.5) / 900_000;
    vi.spyOn(Math, "random").mockReturnValueOnce(at).mockReturnValueOnce(at).mockReturnValue(0.999_999_9);
    expect(await create()).toBe("999999");
  });

  it("sees only the latest games, newest first", async () => {
    const { t, create, join } = await setup();
    const pins = [];
    for (let i = 0; i < RECENT_GAMES + 1; i++) {
      await vi.advanceTimersByTimeAsync(1000);
      pins.unshift(await create());
      await join(ann, "Ann", pins[0]);
    }
    expect((await t.query(api.games.recent, { owner })).map((g) => g.pin)).toEqual(pins.slice(0, RECENT_GAMES));
  });

  it("does not pull people back to a game by just playing on", async () => {
    const { create, join, next, see } = await setup();
    await next();
    const other = await create();
    await join("d".repeat(24), "Dee", other);
    await next();
    expect((await see("d".repeat(24), other)).nextPin).toBeUndefined();
  });

  it("follows the answers on a phone, which goes elsewhere only between games", async () => {
    const { t, pin, create, next, settle, say } = await setup();
    await t.mutation(api.games.inviteRemote, { owner, pin, code });
    await t.mutation(api.games.claimRemote, { pin, code, key });
    const remote = async () => (await t.query(api.games.remote, { pin, key }))!;
    const goesTo = () => t.query(api.games.remoteNext, { pin, key });
    await settle(1000);
    const later = await create();
    expect(await goesTo()).toBe(later);
    await next(); await next();
    expect(await goesTo()).toBeNull();
    expect((await remote()).answered).toBe(0);
    await say(ann, "c");
    expect(await remote()).toMatchObject({ answered: 1, players: 2 });
    await t.mutation(api.games.end, { owner, pin });
    expect(await goesTo()).toBe(later);
  });
});

it("plays a part of a quiz, with a brainstorm in it", async () => {
  const { t, join, game, next, settle, quiz } = await setup();
  const cloud = { id: "w", type: "cloud" as const, prompt: "Where to?", options: [], correct: [], accepted: [], seconds: 20, double: false };
  const six = Array.from({ length: 6 }, (_, i) => ({ ...cloud, id: `w${i}` }));
  await t.mutation(api.quizzes.save, { owner, quiz: { ...quiz, id: "many", questions: six } });
  const pin = await t.mutation(api.games.create, { owner, quizId: "many" });
  await join(ann, "Ann", pin); await join(bo, "Bo", pin);
  await t.mutation(api.games.setLength, { owner, pin, length: 5 });
  await next(pin); await next(pin);
  const { quiz: { questions } } = await game(pin);
  expect(questions).toHaveLength(5);
  const word = (playerId: string, text: string) => t.mutation(api.games.answer, { pin, playerId, questionId: questions[0]!.id, choices: [], text, bigHoot: false });
  await word(ann, "Sea"); await word(bo, "Zoo");
  await settle();
  await t.mutation(api.games.voteOn, { owner, pin, questionId: questions[0]!.id, words: ["sea", "zoo"] });
  const now = await game(pin);
  expect(now).toMatchObject({ phase: "ready", index: 1, length: 5 });
  expect(now.quiz.questions).toHaveLength(6);
  await settle(10_000);
  expect((await t.query(api.games.play, { pin, playerId: ann }))!.question).toMatchObject({ type: "poll", options: [{ text: "Sea" }, { text: "Zoo" }] });
  // The quiz itself stays what it was.
  expect((await t.query(api.quizzes.get, { owner, id: "many" }))!.questions).toHaveLength(6);
});

it("takes the answers of someone who leaves out of the score of the room", async () => {
  const { t, join, game, next, settle, quiz } = await setup();
  const guess = { id: "g", type: "estimate" as const, prompt: "How many?", options: [], correct: [], accepted: [], target: 10, seconds: 20, double: false };
  await t.mutation(api.quizzes.save, { owner, quiz: { ...quiz, id: "one", questions: [guess, { ...guess, id: "h" }] } });
  const pin = await t.mutation(api.games.create, { owner, quizId: "one" });
  await join(ann, "Ann", pin); await join(bo, "Bo", pin); await join("d".repeat(24), "Dee", pin);
  await t.mutation(api.games.setTeams, { owner, pin, teams: 1 });
  await next(pin); await next(pin);
  for (const [playerId, text] of [[ann, "9"], [bo, "9"], ["d".repeat(24), "50"]] as const)
    await t.mutation(api.games.answer, { pin, playerId, questionId: "g", choices: [], text, bigHoot: false });
  await settle();
  expect((await game(pin)).closestAt).toEqual([2]);
  await t.mutation(api.games.leave, { pin, playerId: bo });
  expect(together(await game(pin))).toEqual({ right: 1, asked: 1, stars: 3 });
  await t.mutation(api.games.leave, { pin, playerId: "d".repeat(24) });
  expect((await game(pin)).closestAt).toEqual([1]);
});

it("clears a game with more answers than fit in one go", async () => {
  const { t, pin } = await setup();
  await t.run(async (ctx) => {
    const { _id } = (await ctx.db.query("games").withIndex("by_pin", (q) => q.eq("pin", pin)).unique())!;
    for (let i = 0; i < 2001; i++) await ctx.db.insert("answers", { game: _id, question: "b1", player: `${i}`, choices: [], text: "", bigHoot: false, ms: 1, correct: null, points: null });
  });
  vi.setSystemTime(Date.now() + 8 * 24 * 60 * 60 * 1000);
  await t.mutation(internal.games.cleanUp, {});
  // The game stays until its last answer is gone, or nobody would find those again.
  expect(await t.query(api.games.exists, { pin })).toBe(true);
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  expect(await t.query(api.games.exists, { pin })).toBe(false);
  expect(await t.run((ctx) => ctx.db.query("answers").collect())).toEqual([]);
});

it("does not clear a game that waited for a week and is played now", async () => {
  const { t, pin, create, next, settle } = await setup();
  const other = await create();
  await settle(8 * 24 * HOUR);
  await next();
  await t.mutation(internal.games.cleanUp, {});
  await t.finishInProgressScheduledFunctions();
  expect(await t.query(api.games.exists, { pin })).toBe(true);
  await settle(1);
  await t.finishInProgressScheduledFunctions();
  expect(await t.query(api.games.exists, { pin: other })).toBe(false);
});

it("knows a game of tonight that was made the day before", async () => {
  const { t, pin, create, join, next, settle } = await setup();
  await settle(20 * HOUR);
  await t.mutation(api.games.inviteRemote, { owner, pin, code });
  await t.mutation(api.games.claimRemote, { pin, code, key });
  await next();
  await t.mutation(api.games.end, { owner, pin });
  const second = await create();
  expect((await t.query(api.games.remote, { pin: second, key }))?.pin).toBe(second);
  await join(ann, "Ann", second);
  await next(second);
  await t.mutation(api.games.end, { owner, pin: second });
  expect((await t.query(api.games.evening, { owner, pin: second }))!.rounds).toBe(2);
});

it("counts rounds made in the afternoon to the evening they are played", async () => {
  const { t, pin, create, join, next, settle, game } = await setup();
  const second = await create();
  await settle(7 * HOUR);
  await t.mutation(api.games.inviteRemote, { owner, pin, code });
  await t.mutation(api.games.claimRemote, { pin, code, key });
  await next();
  await t.mutation(api.games.end, { owner, pin });
  expect((await game()).nextPin).toBe(second);
  expect((await t.query(api.games.remote, { pin: second, key }))?.pin).toBe(second);
  await join(ann, "Ann", second);
  await next(second);
  await t.mutation(api.games.end, { owner, pin: second });
  const rounds = async () => (await t.query(api.games.evening, { owner, pin: second }))!.rounds;
  expect(await rounds()).toBe(2);
  // Looked at much later, after many others.
  await settle(24 * HOUR);
  for (let i = 0; i < 21; i++) await create();
  expect(await rounds()).toBe(2);
});

describe("the library", () => {
  it("shows what was changed last first", async () => {
    const { t, quiz } = await setup();
    const first = async () => (await t.query(api.quizzes.list, { owner }))!.map((q) => q.id);
    for (const id of ["sample-web", "sample-belgium", "sample-winter", "sample-web"]) {
      await vi.advanceTimersByTimeAsync(1000);
      await t.mutation(api.quizzes.save, { owner, quiz: { ...quiz, id } });
      expect((await first())[0]).toBe(id);
    }
    expect(await first()).toEqual(["sample-web", "sample-winter", "sample-belgium"]);
  });

  it("gives every save a later time, even when clocks disagree", async () => {
    const { t, quiz } = await setup();
    const save = (base?: number) => t.mutation(api.quizzes.save, { owner, quiz, base });
    const one = await save();
    expect(one).toBeGreaterThanOrEqual(Date.now() - 50);
    vi.setSystemTime(Date.now() - 60_000);
    const two = await save(one);
    expect(two).toBe(one + 1);
    await expect(save(one)).rejects.toThrow(/another device/);
  });

  it("takes a new quiz with a version, a hundred questions and the shortest key", async () => {
    const { t, quiz } = await setup();
    const short = "s".repeat(32);
    await t.mutation(api.quizzes.seed, { owner: short });
    const many = { ...quiz, id: "many", questions: Array.from({ length: 100 }, (_, i) => ({ ...quiz.questions[0]!, id: `q${i}` })) };
    await t.mutation(api.quizzes.save, { owner: short, quiz: many, base: 5 });
    expect((await t.query(api.quizzes.get, { owner: short, id: "many" }))!.questions).toHaveLength(100);
    await expect(t.mutation(api.quizzes.seed, { owner: short.slice(1) })).rejects.toThrow(/Invalid owner/);
  });

  it("checks every picture, from its very first letter", async () => {
    const { t, quiz } = await setup();
    const [a, b] = quiz.questions as [(typeof quiz.questions)[0], (typeof quiz.questions)[0]];
    const save = (...images: string[]) => t.mutation(api.quizzes.save, { owner, quiz: { ...quiz, questions: [{ ...a, image: images[0] }, { ...b, image: images[1] }] } });
    await save("https://example.com/x.png");
    await expect(save("https://example.com/x.png", "data:x")).rejects.toThrow(/not uploaded/);
    await expect(save("javascript:alert('https://x')")).rejects.toThrow(/not uploaded/);
  });
});

describe("the list of scores", () => {
  const add = (t: Awaited<ReturnType<typeof setup>>["t"], n: number, right: number) =>
    t.mutation(api.quizzes.addScore, { share: code, player: n.toString(16).padStart(24, "0"), name: `P${n}`, look, right, total: 7 });

  it("has a hundred places, and none for who comes after that with less", async () => {
    const { t, quiz } = await setup();
    await t.mutation(api.quizzes.share, { owner, id: quiz.id, proposal: code });
    for (let i = 0; i < 100; i++) await add(t, i, 3);
    await add(t, 100, 2);
    const names = async () => (await t.query(api.quizzes.scores, { share: code })).map((s) => s.name);
    expect(await names()).not.toContain("P100");
    expect(await t.run(async (ctx) => (await ctx.db.query("scores").collect()).length)).toBe(100);
    await add(t, 100, 4);
    expect((await names())[0]).toBe("P100");
    expect(await names()).toHaveLength(100);
  });

  it("forgets names after a month and not before, however many there are", async () => {
    const { t, quiz } = await setup();
    await t.mutation(api.quizzes.share, { owner, id: quiz.id, proposal: code });
    await t.run(async (ctx) => {
      for (let i = 0; i < 501; i++) await ctx.db.insert("scores", { share: code, player: `${i}`, name: "P", look, right: 1, total: 7, at: 0 });
    });
    const left = () => t.run(async (ctx) => (await ctx.db.query("scores").collect()).length);
    const DAY = 24 * 60 * 60 * 1000;
    vi.setSystemTime(Date.now() + 29 * DAY);
    await t.mutation(internal.quizzes.cleanUp, {});
    expect(await left()).toBe(501);
    vi.setSystemTime(Date.now() + 2 * DAY);
    await t.mutation(internal.quizzes.cleanUp, {});
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await left()).toBe(0);
  });
});

it("moves a seat once, with its answers, and only to a real secret", async () => {
  const { t, pin, game, next, settle, say, see } = await setup();
  const other = "d".repeat(24);
  await next(); await next();
  await say(ann, "c");
  const before = (await see(ann)).myAnswer;
  await expect(t.mutation(api.games.moveSeat, { pin, from: ann, to: "x" })).rejects.toThrow(/Try joining again/);
  await expect(t.mutation(api.games.moveSeat, { pin, from: "e".repeat(24), to: other })).rejects.toThrow(/already used/);
  await t.mutation(api.games.moveSeat, { pin, from: ann, to: other });
  // The reply got lost, so the phone asks again.
  await t.mutation(api.games.moveSeat, { pin, from: ann, to: other });
  await expect(t.mutation(api.games.moveSeat, { pin, from: ann, to: "e".repeat(24) })).rejects.toThrow(/already used/);
  expect(await t.query(api.games.play, { pin, playerId: ann })).toBeNull();
  expect((await see(other)).myAnswer).toEqual(before);
  await expect(say(ann, "a")).rejects.toThrow(/not in this game/);
  await say(bo, "a");
  await settle();
  expect((await game()).players[other]).toMatchObject({ name: "Ann", correctCount: 1 });
});
