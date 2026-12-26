/// <reference types="vite/client" />
// @vitest-environment edge-runtime
import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api, internal } from "./_generated/api";
import { hardQuestions } from "../src/lib/engine";
import { newQuestion } from "../src/lib/quiz";
import { readyMadeQuizzes } from "../src/lib/ready-made";
import "./games"; // Now and not in the first test, so mutation testing sees who uses what.
import "./quizzes";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.ts", "./**/*.js", "!./**/*.test.ts", "!./**/*.d.ts"]);
const owner = "o".repeat(48);
const look = { body: 0, eyes: 0, hat: 0 };
const ann = "a".repeat(24);
const bo = "b".repeat(24);

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

async function setup() {
  const t = convexTest(schema, modules);
  await t.mutation(api.quizzes.seed, { owner });
  const pin = await t.mutation(api.games.create, { owner, quizId: "sample-belgium" });
  await t.mutation(api.games.join, { pin, id: ann, name: "Ann", look });
  await t.mutation(api.games.join, { pin, id: bo, name: "Bo", look });
  const game = async () => (await t.query(api.games.host, { owner, pin }))!;
  const next = async () => {
    const { phase, index } = await game();
    await t.mutation(api.games.advance, { owner, pin, from: { phase, index } });
  };
  const wait = async (ms: number) => {
    // convex-test pins its clock up to a few ms ahead of the fake one.
    await vi.advanceTimersByTimeAsync(ms + 10);
    await t.finishInProgressScheduledFunctions();
  };
  const say = (playerId: string, choice: string, bigHoot = false) =>
    t.mutation(api.games.answer, { pin, playerId, questionId: "b1", choices: [choice], text: "", bigHoot });
  return { t, pin, game, next, wait, say };
}

it("seeds an owner once and keeps owners apart", async () => {
  const { t } = await setup();
  await t.mutation(api.quizzes.seed, { owner });
  expect(await t.query(api.quizzes.list, { owner })).toHaveLength(3);
  expect(await t.query(api.quizzes.list, { owner: "x".repeat(48) })).toBeNull();
  await t.mutation(api.quizzes.remove, { owner, id: "sample-web" });
  expect(await t.query(api.quizzes.list, { owner })).toHaveLength(2);
});

it("runs a question on server time and closes when everyone answered", async () => {
  const { t, pin, game, next, wait, say } = await setup();
  await next();
  expect((await game()).phase).toBe("ready");
  await wait(4000);
  expect((await game()).phase).toBe("question");
  await say(ann, "c", true);
  await wait(0);
  const view = (await t.query(api.games.play, { pin, playerId: ann }))!;
  expect(view).toMatchObject({ phase: "question", result: null, me: { score: 0, bigHootAvailable: false } });
  await say(bo, "a");
  await wait(0);
  const done = await game();
  expect(done.phase).toBe("reveal");
  expect(done.players[ann]!.score).toBe(300);
  expect(done.answers.b1![bo]).toMatchObject({ correct: false, points: 0 });
});

it("closes on the timer when someone stays silent", async () => {
  const { game, next, wait, say } = await setup();
  await next();
  await wait(4000);
  await say(ann, "c");
  await wait(20_400);
  expect((await game()).phase).toBe("reveal");
});

it("guards the host's controls and explains refusals", async () => {
  const { t, pin } = await setup();
  const stranger = "x".repeat(48);
  expect(await t.query(api.games.host, { owner: stranger, pin })).toBeNull();
  await expect(t.mutation(api.games.end, { owner: stranger, pin })).rejects.toThrow(/Only the host/);
  await expect(t.mutation(api.games.join, { pin, id: "c".repeat(24), name: "ANN", look })).rejects.toThrow(/already/);
});

it("refuses ids that would break the host screen and accepts a repeated join", async () => {
  const { t, pin, game } = await setup();
  await expect(t.mutation(api.games.join, { pin, id: "$" + "a".repeat(23), name: "Eve", look })).rejects.toThrow(/again/);
  await t.mutation(api.games.join, { pin, id: ann, name: "Ann", look });
  expect(Object.keys((await game()).players)).toHaveLength(2);
});

it("never sends other players' secrets to a phone", async () => {
  const { t, pin } = await setup();
  await t.mutation(api.games.end, { owner, pin });
  expect(JSON.stringify(await t.query(api.games.play, { pin, playerId: ann }))).not.toContain(bo);
});

it("forgets games after a week", async () => {
  const { t, pin } = await setup();
  vi.advanceTimersByTime(8 * 24 * 3600 * 1000);
  await t.mutation(internal.games.cleanUp, {});
  expect(await t.query(api.games.exists, { pin })).toBe(false);
});

// The database of convex-test walks through all rows for each read, so this takes a while on a slow machine.
it("handles sixty players answering at the same moment, through to the end", async () => {
  const t = convexTest(schema, modules);
  await t.mutation(api.quizzes.seed, { owner });
  const pin = await t.mutation(api.games.create, { owner, quizId: "sample-winter" });
  const ids = Array.from({ length: 60 }, (_, i) => String(i).padStart(24, "0"));
  await Promise.all(ids.map((id, i) => t.mutation(api.games.join, { pin, id, name: `Owl ${i}`, look })));
  const game = async () => (await t.query(api.games.host, { owner, pin }))!;
  const next = async () => {
    const { phase, index } = await game();
    // Two clicks at once must move one step, not two.
    const click = { owner, pin, from: { phase, index } };
    await Promise.all([t.mutation(api.games.advance, click), t.mutation(api.games.advance, click)]);
  };
  const total = (await game()).quiz.questions.length;
  for (let n = 0; n < total; n++) {
    await next();
    await vi.advanceTimersByTimeAsync(4010);
    await t.finishInProgressScheduledFunctions();
    const { phase, index, quiz } = await game();
    expect([phase, index]).toEqual(["question", n]);
    const q = quiz.questions[n]!;
    await Promise.all(
      ids.map((playerId, i) =>
        t.mutation(api.games.answer, {
          pin,
          playerId,
          questionId: q.id,
          choices: q.correct.length ? q.correct : q.options.slice(0, 1).map((o) => o.id),
          text: q.type === "estimate" ? String(q.target! + i) : (q.accepted[0] ?? ""),
          bigHoot: false,
        }),
      ),
    );
    await vi.advanceTimersByTimeAsync(10);
    await t.finishInProgressScheduledFunctions();
    expect((await game()).phase).toBe("reveal");
    await next();
  }
  const done = await game();
  expect(done.phase).toBe("finished");
  // Of every question, not only the last.
  expect(Object.values(done.answers).map((a) => Object.keys(a).length)).toEqual(Array(total).fill(60));
  expect(done.players[ids[0]!]!.correctCount).toBe(total - 1);
}, 30_000);

it("stores teams, and forgets them when switched off", async () => {
  const { t, pin, game } = await setup();
  const teams = async () => Object.values((await game()).players).map((p) => p.team);
  await t.mutation(api.games.setTeams, { owner, pin, teams: 2 });
  expect(await teams()).toEqual([0, 1]);
  await t.mutation(api.games.pickTeam, { pin, playerId: bo, team: 0 });
  expect(await teams()).toEqual([0, 0]);
  expect(await t.query(api.games.play, { pin, playerId: bo })).toMatchObject({ teamCount: 2, me: { team: 0 } });
  await t.mutation(api.games.setTeams, { owner, pin, teams: 0 });
  expect(await teams()).toEqual([undefined, undefined]);
  expect((await game()).teams).toBeUndefined();
  await expect(t.mutation(api.games.setTeams, { owner: "x".repeat(48), pin, teams: 2 })).rejects.toThrow(/Only the host/);
});

it("refuses to overwrite a quiz that changed on another device", async () => {
  const { t } = await setup();
  const id = "sample-web";
  const quiz = (await t.query(api.quizzes.get, { owner, id }))!;
  const updatedAt = await t.mutation(api.quizzes.save, { owner, quiz: { ...quiz, title: "Phone" }, base: quiz.updatedAt });
  await expect(t.mutation(api.quizzes.save, { owner, quiz: { ...quiz, title: "Laptop" }, base: quiz.updatedAt })).rejects.toThrow(/another device/);
  await t.mutation(api.quizzes.save, { owner, quiz: { ...quiz, title: "Laptop, later" }, base: updatedAt });
  expect((await t.query(api.quizzes.get, { owner, id }))!.title).toBe("Laptop, later");
  // Tabs opened before versions existed keep saving.
  await t.mutation(api.quizzes.save, { owner, quiz });
});

it("runs on autopilot without a host touching anything", async () => {
  const { t, pin, game, next, wait } = await setup();
  await t.mutation(api.games.setAuto, { owner, pin, auto: true });
  await next();
  const total = (await game()).quiz.questions.length;
  for (let i = 0; i < total * 60 && (await game()).phase !== "finished"; i++) await wait(1000);
  expect(await game()).toMatchObject({ phase: "finished", index: total - 1, phaseEndsAt: null });
});

it("lists the host's own games, without the ones nobody joined", async () => {
  const { t, pin } = await setup();
  await t.mutation(api.games.create, { owner, quizId: "sample-web" });
  expect(await t.query(api.games.recent, { owner })).toMatchObject([{ pin, players: 2, phase: "lobby", winners: [] }]);
  await t.mutation(api.games.end, { owner, pin });
  const [game] = await t.query(api.games.recent, { owner });
  expect(game).toMatchObject({ phase: "finished", winners: [] });
  expect(JSON.stringify(game)).not.toContain(ann);
  expect(await t.query(api.games.recent, { owner: "x".repeat(48) })).toEqual([]);
});

it("shuffles this game only, before it starts, for its host", async () => {
  const { t, pin, game, next } = await setup();
  const before = (await t.query(api.quizzes.get, { owner, id: "sample-belgium" }))!;
  await t.mutation(api.games.shuffle, { owner, pin });
  const after = await game();
  expect(after.shuffled).toBe(true);
  expect(Object.keys(after.players)).toHaveLength(2);
  expect(after.quiz.questions.map((q) => q.id).sort()).toEqual(before.questions.map((q) => q.id).sort());
  expect(await t.query(api.quizzes.get, { owner, id: "sample-belgium" })).toEqual(before);
  await expect(t.mutation(api.games.shuffle, { owner: "x".repeat(48), pin })).rejects.toThrow(/Only the host/);
  await next();
  await expect(t.mutation(api.games.shuffle, { owner, pin })).rejects.toThrow(/fixed/);
});

it("takes the room along to the next game", async () => {
  const { t, pin, next } = await setup();
  const view = () => t.query(api.games.play, { pin, playerId: ann });
  const create = () => t.mutation(api.games.create, { owner, quizId: "sample-web" });
  const join = (to: string, id: string) => t.mutation(api.games.join, { pin: to, id, name: id.slice(0, 5), look });
  const nextOf = async (from: string, id: string) => (await t.query(api.games.play, { pin: from, playerId: id }))!.nextPin;
  const cy = "c".repeat(24);
  // Rounds prepared before anyone joined do not pull people away.
  const prepared = await create();
  await create();
  expect((await t.query(api.games.host, { owner, pin: prepared }))!.nextPin).toBeUndefined();
  // Another lobby instead of this one, and then back to this one after all.
  const other = await create();
  expect((await view())!.nextPin).toBe(other);
  await join(other, cy);
  await next();
  expect((await view())!.nextPin).toBeUndefined();
  expect(await nextOf(other, cy)).toBe(pin);
  // A game that is over is never offered.
  await t.mutation(api.games.end, { owner, pin });
  expect(await nextOf(other, cy)).toBeUndefined();
  const last = await create();
  expect((await view())!.nextPin).toBe(last);
  expect(await nextOf(other, cy)).toBe(last);
  // Still the same evening, but not the next day.
  vi.advanceTimersByTime(2 * 60 * 60 * 1000);
  const later = await create();
  expect((await view())!.nextPin).toBe(later);
  vi.advanceTimersByTime(7 * 60 * 60 * 1000);
  await create();
  expect((await view())!.nextPin).toBe(later);
});

it("tells phones the score of the room when everyone plays together", async () => {
  const { t, pin, next } = await setup();
  const view = async () => (await t.query(api.games.play, { pin, playerId: ann }))!;
  await t.mutation(api.games.setTeams, { owner, pin, teams: 1 });
  await next();
  await next();
  expect((await view()).together).toBeUndefined();
  await next();
  const players = (await view()).playerCount;
  expect((await view()).together).toEqual({ right: 0, asked: players, stars: 0 });
  await t.mutation(api.games.end, { owner, pin });
  expect((await view()).together).toEqual({ right: 0, asked: players, stars: 0 });
});

it("ends a game for the lobby the host has open", async () => {
  const { t, next } = await setup();
  const create = (who = owner) => t.mutation(api.games.create, { owner: who, quizId: "sample-web" });
  const first = await create();
  const running = await create();
  await t.mutation(api.games.join, { pin: running, id: ann, name: "Ann", look });
  await next();
  const nextOf = async () => (await t.query(api.games.play, { pin: running, playerId: ann }))!.nextPin;
  const stranger = "s".repeat(32);
  await t.mutation(api.quizzes.seed, { owner: stranger });
  // Nobody can send players to the game of someone else, or to one that does not exist.
  for (const to of [await create(stranger), "000000"]) {
    await t.mutation(api.games.end, { owner, pin: running, next: to });
    expect(await nextOf()).toBeUndefined();
  }
  // Also when that lobby is older, or not the first one after it.
  await t.mutation(api.games.end, { owner, pin: running, next: first });
  expect(await nextOf()).toBe(first);
});

it("reports a question nobody answered", async () => {
  const { t, pin, game, next, wait } = await setup();
  await next();
  await wait(4000);
  for (let i = 0; i < 3; i++) await next();
  expect(await game()).toMatchObject({ phase: "ready", index: 1 });
  await t.mutation(api.games.end, { owner, pin });
  expect(hardQuestions(await game()).map((q) => q.id)).toEqual(["b1"]);
});

it("reports a last question nobody answered, but not one that never opened", async () => {
  const { t, pin, game, next, wait } = await setup();
  await next();
  await wait(4000);
  expect((await game()).phase).toBe("question");
  await t.mutation(api.games.end, { owner, pin });
  expect(hardQuestions(await game()).map((q) => q.id)).toEqual(["b1"]);
});

it("leads from one prepared round to the next", async () => {
  const { t, pin, next } = await setup();
  const create = async () => {
    vi.advanceTimersByTime(1000);
    return t.mutation(api.games.create, { owner, quizId: "sample-web" });
  };
  const second = await create();
  const third = await create();
  await next();
  await t.mutation(api.games.end, { owner, pin });
  const nextOf = async (from: string) => (await t.query(api.games.play, { pin: from, playerId: ann }))!.nextPin;
  expect(await nextOf(pin)).toBe(second);
  await t.mutation(api.games.join, { pin: second, id: ann, name: "Ann", look });
  await t.mutation(api.games.advance, { owner, pin: second, from: { phase: "lobby", index: -1 } });
  await t.mutation(api.games.end, { owner, pin: second });
  expect(await nextOf(second)).toBe(third);
  // A game that already runs goes before a lobby that waits.
  await t.mutation(api.games.join, { pin: third, id: ann, name: "Ann", look });
  await create();
  const running = await create();
  await t.mutation(api.games.join, { pin: running, id: bo, name: "Bo", look });
  await t.mutation(api.games.advance, { owner, pin: third, from: { phase: "lobby", index: -1 } });
  await t.mutation(api.games.advance, { owner, pin: running, from: { phase: "lobby", index: -1 } });
  await t.mutation(api.games.end, { owner, pin: third });
  expect(await nextOf(third)).toBe(running);
});

it("still finds the room after a long list of empty lobbies", async () => {
  const { t, pin, next } = await setup();
  await next();
  const create = () => t.mutation(api.games.create, { owner, quizId: "sample-belgium" });
  let last = "";
  for (let i = 0; i < 12; i++) {
    vi.advanceTimersByTime(1000);
    last = await create();
  }
  expect((await t.query(api.games.recent, { owner })).map((g) => g.pin)).toEqual([pin]);
  await t.mutation(api.games.end, { owner, pin });
  vi.advanceTimersByTime(1000);
  last = await create();
  expect((await t.query(api.games.play, { pin, playerId: ann }))!.nextPin).toBe(last);
});

it("extra time holds back the clock that was already running", async () => {
  const { t, pin, game, next, wait } = await setup();
  await next();
  await wait(4000);
  const { phaseEndsAt } = await game();
  await t.mutation(api.games.extend, { owner, pin, index: 0 });
  expect((await game()).phaseEndsAt).toBe(phaseEndsAt! + 10_000);
  await wait(phaseEndsAt! - Date.now() + 1000);
  expect((await game()).phase).toBe("question");
  await wait(10_000);
  expect((await game()).phase).toBe("reveal");
  const closed = await game();
  await t.mutation(api.games.extend, { owner, pin, index: 0 });
  expect(await game()).toEqual(closed);
});

it("stores an answer that was right after all, and only for this game", async () => {
  const { t, wait } = await setup();
  const quiz = readyMadeQuizzes.find((q) => q.id === "ready-christmas")!;
  const only = { ...quiz, id: "typed", questions: [{ ...quiz.questions[0]!, id: "t", type: "text" as const, options: [], correct: [], accepted: ["Oostende"], image: undefined }] };
  await t.mutation(api.quizzes.save, { owner, quiz: only });
  const pin = await t.mutation(api.games.create, { owner, quizId: "typed" });
  await t.mutation(api.games.join, { pin, id: ann, name: "Ann", look: { body: 0, eyes: 0, hat: 0 } });
  for (const phase of ["lobby", "ready"]) await t.mutation(api.games.advance, { owner, pin, from: { phase, index: phase === "lobby" ? -1 : 0 } });
  await t.mutation(api.games.answer, { pin, playerId: ann, questionId: "t", choices: [], text: "Ostend", bigHoot: true });
  await t.mutation(api.games.advance, { owner, pin, from: { phase: "question", index: 0 } });
  // Phones get a moment to send what was typed.
  await wait(1400);
  const phone = "f".repeat(24);
  const code = "c".repeat(24);
  await t.mutation(api.games.inviteRemote, { owner, pin, code });
  await t.mutation(api.games.claimRemote, { pin, code, key: phone });
  expect((await t.query(api.games.remote, { pin, key: phone }))!.others).toMatchObject([{ text: "Ostend", count: 1 }]);
  await expect(t.mutation(api.games.accept, { owner: ann, pin, questionId: "t", text: "Ostend" })).rejects.toThrow(/Only the host/);
  await t.mutation(api.games.accept, { owner: phone, pin, questionId: "t", text: "Ostend" });
  const game = (await t.query(api.games.host, { owner, pin }))!;
  expect(game.quiz.questions[0]!.accepted).toEqual(["Oostende", "Ostend"]);
  expect(game.players[ann]).toMatchObject({ score: 300, streak: 1, correctCount: 1 });
  expect(game.answers.t![ann]).toMatchObject({ correct: true, points: 300 });
  expect((await t.query(api.quizzes.get, { owner, id: "typed" }))!.questions[0]!.accepted).toEqual(["Oostende"]);
  const undo = (key: string) => t.mutation(api.games.accept, { owner: key, pin, questionId: "t", text: "Ostend", undo: true });
  await expect(undo(ann)).rejects.toThrow(/Only the host/);
  await undo(phone);
  const back = (await t.query(api.games.host, { owner, pin }))!;
  expect(back.quiz.questions[0]!.accepted).toEqual(["Oostende"]);
  expect(back.players[ann]).toMatchObject({ score: 0, streak: 0, correctCount: 0 });
  expect(back.answers.t![ann]).toMatchObject({ correct: false, points: 0 });
  expect((await t.query(api.games.remote, { pin, key: phone }))!).toMatchObject({ accepted: [], others: [{ text: "Ostend" }] });
});

it("stores and plays an order question and a word cloud", async () => {
  const { t } = await setup();
  const quiz = readyMadeQuizzes.find((q) => q.id === "ready-christmas")!;
  const only = { ...quiz, questions: quiz.questions.filter((q) => q.type === "order" || q.type === "cloud") };
  await t.mutation(api.quizzes.save, { owner, quiz: only });
  const pin = await t.mutation(api.games.create, { owner, quizId: only.id });
  await t.mutation(api.games.join, { pin, id: ann, name: "Ann", look });
  const next = async () => {
    const { phase, index } = (await t.query(api.games.host, { owner, pin }))!;
    await t.mutation(api.games.advance, { owner, pin, from: { phase, index } });
    await vi.advanceTimersByTimeAsync(10);
    await t.finishInProgressScheduledFunctions();
  };
  await next(); await next();
  const [order, cloud] = only.questions;
  await t.mutation(api.games.answer, { pin, playerId: ann, questionId: order!.id, choices: order!.options.map((o) => o.id), text: "", bigHoot: false });
  await vi.advanceTimersByTimeAsync(10);
  await t.finishInProgressScheduledFunctions();
  expect((await t.query(api.games.play, { pin, playerId: ann }))!.result!.correct).toBe(true);
  await next(); await next(); await next();
  await t.mutation(api.games.answer, { pin, playerId: ann, questionId: cloud!.id, choices: [], text: "Cosy", bigHoot: false });
  await vi.advanceTimersByTimeAsync(10);
  await t.finishInProgressScheduledFunctions();
  const done = (await t.query(api.games.host, { owner, pin }))!;
  expect(Object.values(done.answers[cloud!.id]!)[0]!.text).toBe("Cosy");
});

it("asks afterwards how it was, and tells only the host how many said what", async () => {
  const { t, pin } = await setup();
  const say = (playerId: string, opinion: number) => t.mutation(api.games.opine, { pin, playerId, opinion });
  const seen = (by = owner) => t.query(api.games.opinions, { owner: by, pin });
  await say(ann, 0);
  expect(await seen()).toEqual([0, 0, 0]);
  await t.mutation(api.games.end, { owner, pin });
  for (const [who, what] of [[ann, 2], [ann, 0], [bo, 1], [bo, 7], [bo, 0.5], ["f".repeat(24), 0]] as const) await say(who, what);
  expect(await seen()).toEqual([1, 1, 0]);
  expect(await seen("x".repeat(48))).toBeNull();
  // On another phone it is still the same player.
  const other = "e".repeat(24);
  await t.mutation(api.games.moveSeat, { pin, from: ann, to: other });
  await say(other, 2);
  expect(await seen()).toEqual([0, 1, 1]);
  vi.advanceTimersByTime(8 * 24 * 3600 * 1000);
  await t.mutation(internal.games.cleanUp, {});
  expect(await t.run((ctx) => ctx.db.query("opinions").collect())).toEqual([]);
  expect(await t.run((ctx) => ctx.db.query("hosts").collect())).toEqual([]);
});

it("still knows the host of a game from before it kept that apart", async () => {
  const { t, pin, next, say } = await setup();
  await t.run(async (ctx) => { for (const row of await ctx.db.query("hosts").collect()) await ctx.db.delete(row._id); });
  await next();
  await next();
  await say(ann, "b");
  expect(Object.keys((await t.query(api.games.given, { owner, pin }))!["b1"]!)).toEqual([ann]);
  expect(await t.query(api.games.given, { owner: "x".repeat(48), pin })).toBeNull();
});

it("passes reactions on to the host only, one per player and never during a question", async () => {
  const { t, pin, next, wait } = await setup();
  const cheer = (playerId: string, kind: number) => t.mutation(api.games.cheer, { pin, playerId, kind });
  const seen = async (by = owner) => (await t.query(api.games.cheers, { owner: by, pin })).map((c) => [c.player, c.kind]);
  await cheer(ann, 1);
  await cheer(ann, 2);
  await cheer("f".repeat(24), 1);
  await cheer(bo, 99);
  expect(await seen()).toEqual([[ann, 1]]);
  expect(await seen("x".repeat(48))).toEqual([]);
  await wait(1500);
  await cheer(ann, 2);
  await cheer(bo, 0);
  expect(await seen()).toEqual([[ann, 2], [bo, 0]]);
  await next();
  await wait(4000);
  await cheer(ann, 3);
  expect(await seen()).toEqual([[ann, 2], [bo, 0]]);
  await t.mutation(api.games.leave, { pin, playerId: ann });
  expect(await seen()).toEqual([[bo, 0]]);
  vi.advanceTimersByTime(8 * 24 * 3600 * 1000);
  await t.mutation(internal.games.cleanUp, {});
  expect(await t.run((ctx) => ctx.db.query("cheers").collect())).toEqual([]);
});

it("keeps the choice that speed does not count, and only for the host", async () => {
  const { t, pin, game, next, wait, say } = await setup();
  await expect(t.mutation(api.games.setCalm, { owner: "x".repeat(48), pin, calm: true })).rejects.toThrow(/Only the host/);
  await t.mutation(api.games.setCalm, { owner, pin, calm: true });
  await t.mutation(api.games.setApart, { owner, pin, apart: true });
  expect(await game()).toMatchObject({ calm: true, apart: true });
  await next();
  await wait(4000);
  const q = (await game()).quiz.questions[0]!;
  expect([q.id, q.type]).toEqual(["b1", "choice"]);
  await wait(3000);
  await say(ann, q.correct[0]!);
  await say(bo, q.correct[0]!);
  await wait(0);
  expect(Object.values((await game()).players).map((p) => p.score)).toEqual([100, 100]);
});

it("lets one phone of the host move the game on, for the whole evening", async () => {
  const { t, pin, game } = await setup();
  const prepared = await t.mutation(api.games.create, { owner, quizId: "sample-winter" });
  const phone = "f".repeat(24);
  const thief = "e".repeat(24);
  const code = "c".repeat(24);
  const see = (key: string, which = pin) => t.query(api.games.remote, { pin: which, key });
  const from = { phase: "lobby", index: -1 };
  await expect(t.mutation(api.games.inviteRemote, { owner: thief, pin, code })).rejects.toThrow(/Only the host/);
  await expect(t.mutation(api.games.inviteRemote, { owner, pin, code: "1" })).rejects.toThrow(/Try again/);
  await expect(t.mutation(api.games.claimRemote, { pin, code, key: phone })).rejects.toThrow(/does not work/);
  await t.mutation(api.games.inviteRemote, { owner, pin, code });
  await t.mutation(api.games.claimRemote, { pin, code, key: phone });
  await t.mutation(api.games.claimRemote, { pin, code, key: phone });
  await expect(t.mutation(api.games.claimRemote, { pin, code, key: thief })).rejects.toThrow(/does not work/);

  expect(await see(thief)).toBeNull();
  expect(await see(phone)).toMatchObject({ phase: "lobby", players: 2, question: null });
  expect(await see(phone, prepared)).toMatchObject({ phase: "lobby", players: 0 });
  await expect(t.mutation(api.games.advance, { owner: thief, pin, from })).rejects.toThrow(/Only the host/);
  await t.mutation(api.games.advance, { owner: phone, pin, from });
  expect((await game()).phase).toBe("ready");
  expect((await see(phone))!.question!.answers).toHaveLength(1);
  // It drives the game and changes nothing about the room.
  expect(await t.query(api.games.host, { owner: phone, pin })).toBeNull();
  await expect(t.mutation(api.games.setLocked, { owner: phone, pin, locked: true })).rejects.toThrow(/Only the host/);
  expect(JSON.stringify(await t.query(api.games.play, { pin, playerId: ann }))).not.toContain(phone);

  await t.mutation(api.games.end, { owner: phone, pin });
  const later = await t.mutation(api.games.create, { owner, quizId: "sample-web" });
  expect(await see(phone, later)).toMatchObject({ phase: "lobby" });
  expect(await t.query(api.games.remoteNext, { pin, key: phone })).toBe(later);
  expect(await t.query(api.games.remoteNext, { pin, key: thief })).toBeNull();
  await t.mutation(api.games.dropRemote, { owner, pin: later });
  expect(await see(phone, later)).toBeNull();
  expect(await see(phone, prepared)).toBeNull();
  // Not through a finished game either, now or in the next one.
  expect(await see(phone)).toBeNull();
  await expect(t.mutation(api.games.claimRemote, { pin, code, key: phone })).rejects.toThrow(/does not work/);
  const last = await t.mutation(api.games.create, { owner, quizId: "sample-web" });
  expect(await see(phone, last)).toBeNull();

  // Closing the invitation keeps whoever just used it.
  await t.mutation(api.games.inviteRemote, { owner, pin: last, code });
  await t.mutation(api.games.claimRemote, { pin: last, code, key: phone });
  await t.mutation(api.games.withdrawRemote, { owner, pin: last });
  expect(await see(phone, last)).not.toBeNull();
  await t.mutation(api.games.dropRemote, { owner, pin: last });
  await t.mutation(api.games.inviteRemote, { owner, pin: last, code });
  await t.mutation(api.games.withdrawRemote, { owner, pin: last });
  await expect(t.mutation(api.games.claimRemote, { pin: last, code, key: phone })).rejects.toThrow(/does not work/);
});

it("shows a player their own answers, and only after the end", async () => {
  const { t, pin, next, wait, say } = await setup();
  await next();
  await wait(4000);
  await say(ann, "a");
  await say(bo, "c");
  await wait(0);
  const back = (playerId: string) => t.query(api.games.review, { pin, playerId });
  expect(await back(ann)).toEqual([]);
  await t.mutation(api.games.end, { owner, pin });
  expect(await back(ann)).toMatchObject([{ correct: false, answers: ["Three"] }]);
  expect(await back(bo)).toMatchObject([{ correct: true, given: "Three" }]);
  expect(await back("x".repeat(24))).toEqual([]);
});

it("adds up the games of an evening, for the host only", async () => {
  const { t, pin } = await setup();
  await t.mutation(api.games.end, { owner, pin });
  await vi.advanceTimersByTimeAsync(1000);
  const second = await t.mutation(api.games.create, { owner, quizId: "sample-winter" });
  await t.mutation(api.games.join, { pin: second, id: ann, name: "Ann", look });
  await t.mutation(api.games.end, { owner, pin: second });
  const night = (await t.query(api.games.evening, { owner, pin: second }))!;
  expect([night.rounds, night.standings.map((s) => [s.name, s.rounds])]).toEqual([2, [["Ann", 2], ["Bo", 1]]]);
  expect((await t.query(api.games.evening, { owner, pin }))!.rounds).toBe(1);
  expect(await t.query(api.games.evening, { owner: "x".repeat(48), pin })).toBeNull();
});

it("asks what was not asked yet, also in a round that was prepared before", async () => {
  const t = convexTest(schema, modules);
  await t.mutation(api.quizzes.seed, { owner });
  const quiz = (await t.query(api.quizzes.get, { owner, id: "sample-belgium" }))!;
  const questions = Array.from({ length: 10 }, (_, i) => ({ ...quiz.questions[0]!, id: `n${i}` }));
  await t.mutation(api.quizzes.save, { owner, quiz: { ...quiz, id: "ten", questions } });
  const pins = [await t.mutation(api.games.create, { owner, quizId: "ten" }), await t.mutation(api.games.create, { owner, quizId: "ten" })];
  const asked: string[] = [];
  for (const pin of pins) {
    await t.mutation(api.games.setLength, { owner, pin, length: 5 });
    await t.mutation(api.games.join, { pin, id: ann, name: "Ann", look });
    await t.mutation(api.games.advance, { owner, pin, from: { phase: "lobby", index: -1 } });
    await t.run(async (ctx) => { const row = (await ctx.db.query("games").withIndex("by_pin", (q) => q.eq("pin", pin)).unique())!; await ctx.db.patch(row._id, { index: 4 }); });
    asked.push(...(await t.query(api.games.host, { owner, pin }))!.quiz.questions.map((q) => q.id));
  }
  expect(new Set(asked).size).toBe(10);
});

it("still closes a question for a job that the version before planned", async () => {
  const { t, pin, game, next, say } = await setup();
  await next();
  await next();
  const id = await t.run(async (ctx) => (await ctx.db.query("games").withIndex("by_pin", (q) => q.eq("pin", pin)).unique())!._id);
  await say(ann, "b");
  await t.mutation(internal.games.closeIfDone, { game: id });
  expect((await game()).phase).toBe("question");
  await say(bo, "b");
  await t.mutation(internal.games.closeIfDone, { game: id });
  expect((await game()).phase).toBe("reveal");
});

it("plays again when the remote control asks, once, by the same rules", async () => {
  const { t, pin, game } = await setup();
  const key = "c".repeat(24);
  await t.mutation(api.games.setTeams, { owner, pin, teams: 2 });
  await t.mutation(api.games.inviteRemote, { owner, pin, code: "d".repeat(24) });
  await t.mutation(api.games.claimRemote, { pin, code: "d".repeat(24), key });
  expect(await t.mutation(api.games.again, { owner: key, pin })).toBeNull();
  await t.mutation(api.games.end, { owner: key, pin });
  // The lobby was opened this afternoon.
  await t.run(async (ctx) => { const old = (await ctx.db.query("games").first())!; await ctx.db.patch(old._id, { createdAt: old.createdAt - 7 * 3_600_000 }); });
  const next = (await t.mutation(api.games.again, { owner: key, pin }))!;
  expect(next).toMatch(/^\d{6}$/);
  expect(await t.mutation(api.games.again, { owner, pin })).toBe(next);
  expect(await game()).toMatchObject({ again: next });
  expect(await t.query(api.games.host, { owner, pin: next })).toMatchObject({ teams: 2, remote: key, phase: "lobby" });
  // Once that one is over as well, there is another.
  await t.mutation(api.games.end, { owner, pin: next });
  expect(await t.mutation(api.games.again, { owner, pin })).not.toBe(next);
});

it("gives a break another minute on the server too", async () => {
  const t = convexTest(schema, modules);
  await t.mutation(api.quizzes.seed, { owner });
  const quiz = (await t.query(api.quizzes.get, { owner, id: "sample-belgium" }))!;
  const slide = { ...quiz.questions[0]!, id: "s", type: "slide" as const, options: [], correct: [], minutes: 5 };
  await t.mutation(api.quizzes.save, { owner, quiz: { ...quiz, id: "rest", questions: [slide, quiz.questions[0]!] } });
  const pin = await t.mutation(api.games.create, { owner, quizId: "rest" });
  await t.mutation(api.games.join, { pin, id: ann, name: "Ann", look });
  await t.mutation(api.games.advance, { owner, pin, from: { phase: "lobby", index: -1 } });
  await t.mutation(api.games.extend, { owner, pin, index: 0 });
  expect((await t.query(api.games.stage, { pin }))!.question!.minutes).toBe(6);
});

it("settles a shared first place among those who share it", async () => {
  const { t, wait } = await setup();
  const only = { ...newQuestion("choice"), id: "only", prompt: "Which?", options: [{ id: "a", text: "A" }, { id: "b", text: "B" }], correct: ["a"] };
  await t.mutation(api.quizzes.save, { owner, quiz: { id: "one", title: "One", description: "", emoji: "x", updatedAt: 0, questions: [only] } });
  const pin = await t.mutation(api.games.create, { owner, quizId: "one" });
  const now = async () => (await t.query(api.games.host, { owner, pin }))!;
  const on = async () => { const { phase, index } = await now(); await t.mutation(api.games.advance, { owner, pin, from: { phase, index } }); };
  const cas = "c".repeat(24);
  for (const [playerId, name] of [[ann, "Ann"], [bo, "Bo"], [cas, "Cas"]] as const) await t.mutation(api.games.join, { pin, id: playerId, name, look });
  await t.mutation(api.games.setCalm, { owner, pin, calm: true });
  await on();
  await on();
  const say = (playerId: string, questionId: string, choices: string[], text: string) => t.mutation(api.games.answer, { pin, playerId, questionId, choices, text, bigHoot: false });
  await say(ann, "only", ["a"], "");
  await say(bo, "only", ["a"], "");
  await say(cas, "only", ["b"], "");
  await wait(0);
  await t.mutation(api.games.breakTie, { owner, pin, prompt: "How many?" });
  await on();
  const tie = (await now()).quiz.questions[1]!;
  expect(tie.among).toEqual(["Ann", "Bo"]);
  await expect(say(cas, tie.id, [], "40")).rejects.toThrow("not for you");
  await say(ann, tie.id, [], String(tie.target!));
  expect((await now()).phase).toBe("question");
  await say(bo, tie.id, [], "1");
  await wait(0);
  const { phase, players } = await now();
  expect(phase).toBe("reveal");
  expect([ann, bo, cas].map((id) => players[id]!.score)).toEqual([101, 100, 0]);
  await on();
  expect((await now()).phase).toBe("finished");
});

it("gives a new remote control the games of tonight, not those of the days before", async () => {
  const { t, pin } = await setup();
  await vi.advanceTimersByTimeAsync(13 * 3_600_000);
  const today = await t.mutation(api.games.create, { owner, quizId: "sample-winter" });
  const later = await t.mutation(api.games.create, { owner, quizId: "sample-web" });
  const [code, phone] = ["c".repeat(24), "f".repeat(24)];
  await t.mutation(api.games.inviteRemote, { owner, pin: today, code });
  await t.mutation(api.games.claimRemote, { pin: today, code, key: phone });
  const sees = async (which: string) => (await t.query(api.games.remote, { pin: which, key: phone })) !== null;
  expect([await sees(today), await sees(later), await sees(pin)]).toEqual([true, true, false]);
  await expect(t.mutation(api.games.end, { owner: phone, pin })).rejects.toThrow(/Only the host/);
});

it("points phones to the next game only until that is over", async () => {
  const { t, pin } = await setup();
  const next = await t.mutation(api.games.create, { owner, quizId: "sample-winter" });
  const pointed = async () => (await t.query(api.games.stage, { pin }))!.nextPin;
  // Everyone who waits in the lobby comes along at once.
  expect(await pointed()).toBe(next);
  await t.mutation(api.games.end, { owner, pin, next });
  expect(await pointed()).toBe(next);
  // A door that is closed can open again, a game that is over cannot.
  await t.mutation(api.games.setLocked, { owner, pin: next, locked: true });
  expect(await pointed()).toBe(next);
  await t.mutation(api.games.end, { owner, pin: next });
  expect(await pointed()).toBeUndefined();
});
