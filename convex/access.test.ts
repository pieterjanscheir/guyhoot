/// <reference types="vite/client" />
// @vitest-environment edge-runtime
/** What strangers and broken clients can and cannot do. */
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as games from "./games";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import "./games"; // Now and not in the first test, so mutation testing sees who uses what.
import { MAX_UPLOAD } from "./quizzes";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.ts", "./**/*.js", "!./**/*.test.ts", "!./**/*.d.ts"]);
const owner = "o".repeat(48);
const stranger = "x".repeat(48);
const look = { body: 0, eyes: 0, hat: 0 };
const ann = "a".repeat(24);
const from = { phase: "lobby", index: -1 };

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

async function setup() {
  const t = convexTest(schema, modules);
  await t.mutation(api.quizzes.seed, { owner });
  const pin = await t.mutation(api.games.create, { owner, quizId: "sample-belgium" });
  await t.mutation(api.games.join, { pin, id: ann, name: "Ann", look });
  const quiz = (await t.query(api.quizzes.get, { owner, id: "sample-belgium" }))!;
  return { t, pin, quiz };
}

describe("a stranger", () => {
  it("cannot use any of the host's controls", async () => {
    const { t, pin } = await setup();
    const as = { owner: stranger, pin };
    const attempts = {
      advance: () => t.mutation(api.games.advance, { ...as, from }),
      end: () => t.mutation(api.games.end, as),
      setLocked: () => t.mutation(api.games.setLocked, { ...as, locked: true }),
      setTeams: () => t.mutation(api.games.setTeams, { ...as, teams: 2 }),
      again: () => t.mutation(api.games.again, as),
      shuffle: () => t.mutation(api.games.shuffle, as),
      extend: () => t.mutation(api.games.extend, { ...as, index: -1 }),
      accept: () => t.mutation(api.games.accept, { ...as, questionId: "x", text: "x" }),
      breakTie: () => t.mutation(api.games.breakTie, { ...as, prompt: "How many?" }),
      voteOn: () => t.mutation(api.games.voteOn, { ...as, questionId: "x", words: [] }),
      setCounts: () => t.mutation(api.games.setCounts, { ...as, questionId: "x", counts: false }),
      setLength: () => t.mutation(api.games.setLength, { ...as, length: 5 }),
      setRoomy: () => t.mutation(api.games.setRoomy, { ...as, roomy: true }),
      setDice: () => t.mutation(api.games.setDice, { ...as, dice: true }),
      setCalm: () => t.mutation(api.games.setCalm, { ...as, calm: true }),
      inviteRemote: () => t.mutation(api.games.inviteRemote, { ...as, code: "a".repeat(24) }),
      withdrawRemote: () => t.mutation(api.games.withdrawRemote, as),
      setApart: () => t.mutation(api.games.setApart, { ...as, apart: true }),
      setAuto: () => t.mutation(api.games.setAuto, { ...as, auto: true }),
    };
    // Everything else that is open to the world. A new control has to be in one of the two lists.
    // These ask for a player, a code, or only touch what is their own.
    const others = new Set(["join", "pickTeam", "leave", "moveSeat", "answer", "cheer", "opine", "claimRemote", "create", "dropRemote", "clock"]);
    const open = Object.entries(games).filter(([, f]) => "isMutation" in f && f.isMutation && "isPublic" in f && f.isPublic).map(([name]) => name);
    expect(open.filter((name) => !(name in attempts) && !others.has(name))).toEqual([]);
    const before = await t.query(api.games.host, { owner, pin });
    for (const [name, attempt] of Object.entries(attempts)) await expect(attempt(), name).rejects.toThrow(/Only the host/);
    expect(await t.query(api.games.host, { owner, pin })).toEqual(before);
    for (const ask of [api.games.host, api.games.hosted, api.games.given]) expect(await t.query(ask, as)).toBeNull();
    expect(await t.query(api.games.recent, { owner: stranger })).toEqual([]);
  });

  it("cannot read, change, host or delete someone else's quizzes", async () => {
    const { t, quiz } = await setup();
    await t.mutation(api.quizzes.seed, { owner: stranger });
    const mine = { ...quiz, id: "private", title: "Private" };
    await t.mutation(api.quizzes.save, { owner, quiz: mine });
    expect(await t.query(api.quizzes.get, { owner: stranger, id: "private" })).toBeNull();
    await expect(t.mutation(api.games.create, { owner: stranger, quizId: "private" })).rejects.toThrow(/no longer exists/);
    await t.mutation(api.quizzes.remove, { owner: stranger, id: "private" });
    // Same id in another library is another quiz.
    await t.mutation(api.quizzes.save, { owner: stranger, quiz: { ...mine, title: "Stolen" } });
    expect((await t.query(api.quizzes.get, { owner, id: "private" }))!.title).toBe("Private");
  });

  it("learns nothing from a PIN alone", async () => {
    const { t, pin } = await setup();
    expect(await t.query(api.games.play, { pin, playerId: "f".repeat(24) })).toBeNull();
    expect(await t.query(api.games.exists, { pin })).toBe(true);
    expect(await t.query(api.games.exists, { pin: "nope" })).toBe(false);
    expect(await t.query(api.games.door, { pin })).toEqual({});
    expect(await t.query(api.games.stage, { pin: "nope" })).toBeNull();
    const stage = (await t.query(api.games.stage, { pin }))!;
    expect(await t.query(api.games.seat, { game: stage.game, playerId: "f".repeat(24) })).toBeNull();
    expect(await t.query(api.games.door, { pin: "nope" })).toBeNull();
  });

  it("cannot answer without a seat", async () => {
    const { t, pin, quiz } = await setup();
    await t.mutation(api.games.advance, { owner, pin, from });
    await t.mutation(api.games.advance, { owner, pin, from: { phase: "ready", index: 0 } });
    const answer = { pin, questionId: quiz.questions[0]!.id, choices: quiz.questions[0]!.correct, text: "", bigHoot: false };
    await expect(t.mutation(api.games.answer, { ...answer, playerId: "f".repeat(24) })).rejects.toThrow(/not in this game/);
    await expect(t.mutation(api.games.answer, { ...answer, playerId: ann, questionId: "b2" })).rejects.toThrow(/closed/);
  });
});

describe("a phone before the reveal", () => {
  it("does not receive the answer or its explanation", async () => {
    const { t, pin, quiz } = await setup();
    await t.mutation(api.games.advance, { owner, pin, from });
    for (const phase of ["ready", "question"]) {
      const view = (await t.query(api.games.play, { pin, playerId: ann }))!;
      const stage = JSON.stringify(await t.query(api.games.stage, { pin }));
      expect(stage).not.toContain(ann);
      expect(view.phase).toBe(phase);
      expect(view.result).toBeNull();
      for (const secret of ["correct", "accepted", "target", "note"]) expect(view.question).not.toHaveProperty(secret);
      if (quiz.questions[0]!.note) expect(JSON.stringify(view)).not.toContain(quiz.questions[0]!.note);
      if (phase === "ready") await t.mutation(api.games.advance, { owner, pin, from: { phase, index: 0 } });
    }
  });
});

describe("limits", () => {
  it("refuses weak library keys and libraries that were never opened", async () => {
    const { t, quiz } = await setup();
    await expect(t.mutation(api.quizzes.seed, { owner: "short" })).rejects.toThrow(/Invalid owner/);
    await expect(t.mutation(api.quizzes.save, { owner: stranger, quiz })).rejects.toThrow(/Open your quizzes/);
    await expect(t.mutation(api.quizzes.uploadUrl, { owner: stranger })).rejects.toThrow(/Open your quizzes/);
  });

  it("refuses too many questions, embedded pictures and unknown fields", async () => {
    const { t, quiz } = await setup();
    const q = quiz.questions[0]!;
    const save = (questions: object[]) => t.mutation(api.quizzes.save, { owner, quiz: { ...quiz, questions: questions as typeof quiz.questions } });
    await expect(save(Array.from({ length: 101 }, () => q))).rejects.toThrow(/100 questions/);
    for (const image of ["data:image/png;base64,AAAA", "http://example.com/x.png", "http://127.0.0.1.example.com:1/x"])
      await expect(save([{ ...q, image }]), image).rejects.toThrow(/not uploaded/);
    await save([{ ...q, image: "http://127.0.0.1:3210/api/storage/x" }]);
    await expect(save([{ ...q, clip: "data:audio/wav;base64,AAAA" }])).rejects.toThrow(/not uploaded/);
    await save([{ ...q, clip: "https://example.convex.cloud/api/storage/x" }]);
    await expect(save([{ ...q, surprise: 1 }])).rejects.toThrow();
  });

  it("takes the largest quiz the editor can make, and nothing larger", async () => {
    const { t, quiz } = await setup();
    const [url, id] = [`https://${"a".repeat(40)}.convex.cloud/api/storage/${"a".repeat(36)}`, "a".repeat(24)];
    const q = {
      ...quiz.questions[0]!, id, prompt: "é".repeat(240), note: "é".repeat(240), image: url, clip: url, unit: "u".repeat(20), seconds: 180,
      options: Array.from({ length: 6 }, () => ({ id, text: "é".repeat(120), image: url })), correct: Array(6).fill(id) as string[], accepted: Array(10).fill("é".repeat(80)) as string[],
    };
    const save = (questions: typeof q[], extra = {}) => t.mutation(api.quizzes.save, { owner, quiz: { ...quiz, title: "é".repeat(80), questions, ...extra } });
    await save(Array(100).fill(q) as typeof q[]);
    // Counted as right during a game, and then in a quiz made of the hardest questions.
    await save([{ ...q, accepted: Array(110).fill("a") as string[] }]);
    const long = "a".repeat(65);
    for (const wrong of [
      { options: Array(7).fill(q.options[0]) }, { correct: Array(7).fill(id) }, { accepted: Array(201).fill("a") }, { id: long }, { options: [{ id: long, text: "a" }] },
      { seconds: 0 }, { seconds: 601 }, { seconds: NaN }, { seconds: Infinity }, { prompt: "a".repeat(500_000) },
    ]) await expect(save([{ ...q, ...wrong } as typeof q]), Object.keys(wrong)[0]).rejects.toThrow(/too large/);
    await expect(save([q], { id: long })).rejects.toThrow(/too large/);
    await expect(t.mutation(api.quizzes.seed, { owner: "o".repeat(65) })).rejects.toThrow(/Invalid owner/);
  });

  it("stops at two hundred quizzes, but still saves the ones that exist", async () => {
    const { t, quiz } = await setup();
    await t.run(async (ctx) => {
      for (let i = 3; i < 200; i++) await ctx.db.insert("quizzes", { owner, ...quiz, id: `q${i}` });
    });
    await expect(t.mutation(api.quizzes.save, { owner, quiz: { ...quiz, id: "more" } })).rejects.toThrow(/library is full/);
    await t.mutation(api.quizzes.save, { owner, quiz: { ...quiz, id: "q3", title: "Changed" } });
    expect((await t.query(api.quizzes.get, { owner, id: "q3" }))!.title).toBe("Changed");
  });

  it("seats a hundred players and no more", async () => {
    const { t, pin } = await setup();
    const id = (i: number) => i.toString(16).padStart(24, "0");
    for (let i = 1; i < 100; i++) await t.mutation(api.games.join, { pin, id: id(i), name: `Owl ${i}`, look });
    await expect(t.mutation(api.games.join, { pin, id: id(100), name: "Late", look })).rejects.toThrow(/full/);
  });

  it("closes the door", async () => {
    const { t, pin } = await setup();
    await t.mutation(api.games.setLocked, { owner, pin, locked: true });
    await expect(t.mutation(api.games.join, { pin, id: "b".repeat(24), name: "Bo", look })).rejects.toThrow(/door/);
  });
});

describe("pictures", () => {
  it("are uploaded and read back only by someone with a library", async () => {
    const { t } = await setup();
    expect(await t.mutation(api.quizzes.uploadUrl, { owner })).toMatch(/^https?:/);
    const storageId = (await t.run((ctx) => ctx.storage.store(new Blob(["x"])))) as Id<"_storage">;
    expect(await t.mutation(api.quizzes.imageUrl, { owner, storageId })).toMatch(/^https:/);
    await expect(t.mutation(api.quizzes.imageUrl, { owner: stranger, storageId })).rejects.toThrow(/Open your quizzes/);
    await t.run((ctx) => ctx.storage.delete(storageId));
    await expect(t.mutation(api.quizzes.imageUrl, { owner, storageId })).rejects.toThrow(/could not be found/);
  });

  it("are thrown away when they are too large", async () => {
    const { t } = await setup();
    const store = (size: number) => t.run((ctx) => ctx.storage.store(new Blob([new Uint8Array(size)]))) as Promise<Id<"_storage">>;
    const [fits, large] = [await store(MAX_UPLOAD), await store(MAX_UPLOAD + 1)];
    expect(await t.mutation(api.quizzes.imageUrl, { owner, storageId: fits })).toMatch(/^https:/);
    expect(await t.mutation(api.quizzes.imageUrl, { owner, storageId: large })).toBeNull();
    expect(await t.run((ctx) => ctx.storage.getUrl(large))).toBeNull();
  });
});

describe("leaving", () => {
  it("removes someone's answers too, and closes the question for the rest", async () => {
    const { t, pin, quiz } = await setup();
    const bo = "b".repeat(24);
    await t.mutation(api.games.join, { pin, id: bo, name: "Bo", look });
    await t.mutation(api.games.advance, { owner, pin, from });
    await t.mutation(api.games.advance, { owner, pin, from: { phase: "ready", index: 0 } });
    const q = quiz.questions[0]!;
    await t.mutation(api.games.answer, { pin, playerId: ann, questionId: q.id, choices: q.correct, text: "", bigHoot: false });
    await t.mutation(api.games.leave, { pin, playerId: bo });
    await t.mutation(api.games.leave, { pin, playerId: bo });
    expect((await t.query(api.games.host, { owner, pin }))!.phase).toBe("reveal");
    await t.mutation(api.games.leave, { pin, playerId: ann });
    expect(await t.run((ctx) => ctx.db.query("answers").collect())).toEqual([]);
  });
});

it("deletes everything of an old game, and nothing of a recent one", async () => {
  const { t, pin } = await setup();
  vi.advanceTimersByTime(6 * 24 * 3600 * 1000);
  const recent = await t.mutation(api.games.create, { owner, quizId: "sample-web" });
  vi.advanceTimersByTime(2 * 24 * 3600 * 1000);
  await t.mutation(internal.games.cleanUp, {});
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  expect(await t.query(api.games.exists, { pin })).toBe(false);
  expect(await t.query(api.games.exists, { pin: recent })).toBe(true);
  expect(await t.run((ctx) => ctx.db.query("players").collect())).toEqual([]);
});

it("only stores pictures that were uploaded, also for an option", async () => {
  const { t, quiz } = await setup();
  const save = (picture: string, option: string) => {
    const [first, ...rest] = quiz.questions;
    const options = first!.options.map((o, i) => (i ? o : { ...o, text: "", image: option }));
    return t.mutation(api.quizzes.save, { owner, quiz: { ...quiz, questions: [{ ...first!, image: picture, options }, ...rest] } });
  };
  const good = "https://example.convex.cloud/api/storage/x";
  const bad = "data:image/png;base64,AAAA";
  await expect(save(bad, good)).rejects.toThrow(/not uploaded properly/);
  await expect(save(good, bad)).rejects.toThrow(/not uploaded properly/);
  await save(good, good);
  expect((await t.query(api.quizzes.get, { owner, id: quiz.id }))!.questions[0]!.options[0]).toMatchObject({ text: "", image: good });
});

describe("a shared quiz", () => {
  const code = "c".repeat(24);
  it("keeps a list of scores while it is shared, for a month at most", async () => {
    const { t, quiz } = await setup();
    const add = (player: string, right: number, extra = {}) =>
      t.mutation(api.quizzes.addScore, { share: code, player: player.repeat(24), name: player, look: { body: 0, eyes: 0, hat: 0 }, right, total: 7, ...extra });
    const list = async () => (await t.query(api.quizzes.scores, { share: code })).map((s) => [s.name, s.right]);
    await expect(add("a", 5)).rejects.toThrow(/not shared/);
    await t.mutation(api.quizzes.share, { owner, id: quiz.id, proposal: code });
    await add("a", 5);
    await add("b", 6);
    await add("a", 4);
    expect(await list()).toEqual([["b", 6], ["a", 5]]);
    await add("a", 7);
    expect(await list()).toEqual([["a", 7], ["b", 6]]);
    await expect(add("c", 8)).rejects.toThrow(/cannot be right/);
    await expect(add("c", 1, { player: "short" })).rejects.toThrow(/cannot be right/);
    expect(JSON.stringify(await t.query(api.quizzes.scores, { share: code }))).not.toContain("a".repeat(24));
    await t.mutation(api.quizzes.unshare, { owner, id: quiz.id });
    expect(await list()).toEqual([]);

    await t.mutation(api.quizzes.share, { owner, id: quiz.id, proposal: code });
    await add("a", 5);
    await t.mutation(internal.quizzes.cleanUp, {});
    expect(await list()).toHaveLength(1);
    vi.advanceTimersByTime(31 * 24 * 3600 * 1000);
    await t.mutation(internal.quizzes.cleanUp, {});
    expect(await list()).toEqual([]);
    await add("a", 5);
    await t.mutation(api.quizzes.remove, { owner, id: quiz.id });
    expect(await t.run((ctx) => ctx.db.query("scores").collect())).toEqual([]);
  });

  it("takes scores until the deadline, which only the owner sets", async () => {
    const { t, quiz } = await setup();
    const set = (at: number | null, by = owner) => t.mutation(api.quizzes.setCloses, { owner: by, id: quiz.id, at });
    const closes = () => t.query(api.quizzes.closes, { share: code });
    const add = () => t.mutation(api.quizzes.addScore, { share: code, player: "a".repeat(24), name: "Ann", look: { body: 0, eyes: 0, hat: 0 }, right: 5, total: 7 });
    const hour = 3600 * 1000;
    await expect(set(Date.now() + hour)).rejects.toThrow(/not shared/);
    await t.mutation(api.quizzes.share, { owner, id: quiz.id, proposal: code });
    expect(await closes()).toBeNull();
    await expect(set(Date.now() + hour, stranger)).rejects.toThrow(/not shared/);
    await expect(set(Date.now())).rejects.toThrow(/next month/);
    const at = Date.now() + hour;
    await set(at);
    // Editing keeps it, and the quiz itself says nothing about it.
    await t.mutation(api.quizzes.save, { owner, quiz: { ...quiz, title: "Better" } });
    expect(await closes()).toBe(at);
    expect(await t.query(api.quizzes.shared, { share: code })).not.toHaveProperty("closes");
    await add();
    vi.advanceTimersByTime(hour);
    await expect(add()).rejects.toThrow(/closed/);
    await set(null);
    await add();
    await set(Date.now() + hour);
    await t.mutation(api.quizzes.unshare, { owner, id: quiz.id });
    await t.mutation(api.quizzes.share, { owner, id: quiz.id, proposal: code });
    expect(await closes()).toBeNull();
  });

  it("can be read with the link, until the owner stops sharing", async () => {
    const { t, quiz } = await setup();
    const share = (proposal: string, by = owner) => t.mutation(api.quizzes.share, { owner: by, id: quiz.id, proposal });
    expect(await t.query(api.quizzes.shared, { share: code })).toBeNull();
    await expect(share("short")).rejects.toThrow(/again/);
    await expect(share(code, stranger)).rejects.toThrow(/no longer exists/);
    expect(await share(code)).toBe(code);
    // Asking again gives the same link, so one already sent keeps working.
    expect(await share("d".repeat(24))).toBe(code);
    expect(await t.query(api.quizzes.shared, { share: code })).toEqual(quiz);
    // The notes for whoever hosts are for nobody else.
    await t.mutation(api.quizzes.save, { owner, quiz: { ...quiz, questions: quiz.questions.map((q) => ({ ...q, cue: "Ask Opa" })) } });
    expect(await t.query(api.quizzes.shared, { share: code })).toMatchObject({ questions: quiz.questions });
    expect(JSON.stringify(await t.query(api.quizzes.shared, { share: code }))).not.toContain("Ask Opa");
    expect(JSON.stringify(await t.query(api.quizzes.shared, { share: code }))).not.toContain(owner);

    expect(await t.query(api.quizzes.sharedIds, { owner })).toEqual([quiz.id]);
    expect(await t.query(api.quizzes.sharedIds, { owner: stranger })).toEqual([]);
    // Editing keeps the link; hosting and reading are not disturbed by it.
    await t.mutation(api.quizzes.save, { owner, quiz: { ...quiz, title: "Better" } });
    expect((await t.query(api.quizzes.shared, { share: code }))!.title).toBe("Better");
    await t.mutation(api.games.create, { owner, quizId: quiz.id });
    expect(await t.query(api.quizzes.get, { owner, id: quiz.id })).not.toHaveProperty("share");

    await t.mutation(api.quizzes.unshare, { owner: stranger, id: quiz.id });
    expect(await t.query(api.quizzes.shared, { share: code })).not.toBeNull();
    await t.mutation(api.quizzes.unshare, { owner, id: quiz.id });
    expect(await t.query(api.quizzes.shared, { share: code })).toBeNull();
  });

  it("cannot be given a link that is already someone else's", async () => {
    const { t, quiz } = await setup();
    await t.mutation(api.quizzes.share, { owner, id: quiz.id, proposal: code });
    await t.mutation(api.quizzes.seed, { owner: stranger });
    await expect(t.mutation(api.quizzes.share, { owner: stranger, id: quiz.id, proposal: code })).rejects.toThrow(/again/);
  });
});

it("cleans up an old game with far too much in it, in parts", async () => {
  const { t, pin } = await setup();
  await t.run(async (ctx) => {
    const game = (await ctx.db.query("games").first())!._id;
    for (let i = 0; i < 12; i++) await ctx.db.insert("answers", { game, question: "q", player: `${i}`, choices: [], text: "x".repeat(900_000), bigHoot: false, ms: 0, correct: null, points: null });
  });
  vi.advanceTimersByTime(8 * 24 * 3600 * 1000);
  await t.mutation(internal.games.cleanUp, {});
  // Not all in one go.
  expect(await t.run(async (ctx) => (await ctx.db.query("answers").collect()).length)).toBe(8);
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  expect(await t.query(api.games.exists, { pin })).toBe(false);
  expect(await t.run((ctx) => ctx.db.query("answers").collect())).toEqual([]);
});

it("keeps the result when someone leaves after the end", async () => {
  const { t, pin } = await setup();
  await t.mutation(api.games.advance, { owner, pin, from });
  await t.mutation(api.games.end, { owner, pin });
  await t.mutation(api.games.leave, { pin, playerId: ann });
  expect(Object.keys((await t.query(api.games.host, { owner, pin }))!.players)).toEqual([ann]);
});

it("tells the team sizes to everyone at once", async () => {
  const { t, pin } = await setup();
  await t.mutation(api.games.join, { pin, id: "b".repeat(24), name: "Bo", look });
  expect(await t.query(api.games.teamSizes, { pin })).toEqual([]);
  await t.mutation(api.games.setTeams, { owner, pin, teams: 3 });
  expect(await t.query(api.games.teamSizes, { pin })).toEqual([1, 1, 0]);
  await t.mutation(api.games.pickTeam, { pin, playerId: ann, team: 2 });
  await t.mutation(api.games.pickTeam, { pin, playerId: ann, team: 2 });
  expect(await t.query(api.games.teamSizes, { pin })).toEqual([0, 1, 1]);
  // Pages from before this still get them with the rest.
  const teams = async (sizesApart?: boolean) => (await t.query(api.games.play, { pin, playerId: ann, sizesApart }))!.teams.map((x) => x.team);
  expect(await teams()).toEqual([1, 2]);
  expect(await teams(true)).toEqual([2]);
  await t.mutation(api.games.advance, { owner, pin, from });
  expect(await t.query(api.games.teamSizes, { pin })).toEqual([]);
  expect(await t.query(api.games.teamSizes, { pin: "nope" })).toEqual([]);
});

it("lets only the owner take a name off the list of scores", async () => {
  const { t, quiz } = await setup();
  const share = await t.mutation(api.quizzes.share, { owner, id: quiz.id, proposal: "c".repeat(24) });
  const add = (player: string, name: string) => t.mutation(api.quizzes.addScore, { share, player: player.repeat(24), name, look, right: 1, total: 2 });
  await add("a", "Rude");
  await add("b", "Bo");
  // Another one of that name, with another score.
  await t.mutation(api.quizzes.addScore, { share, player: "d".repeat(24), name: "Rude", look, right: 2, total: 2 });
  const rude = { name: "Rude", right: 1, total: 2 };
  await expect(t.mutation(api.quizzes.removeScore, { owner: stranger, share, ...rude })).rejects.toThrow(/not shared/);
  await expect(t.mutation(api.quizzes.removeScore, { owner, share: "nope", ...rude })).rejects.toThrow(/not shared/);
  await t.mutation(api.quizzes.removeScore, { owner, share, ...rude });
  expect((await t.query(api.quizzes.scores, { share })).map((s) => `${s.name} ${s.right}`)).toEqual(["Rude 2", "Bo 1"]);
});
