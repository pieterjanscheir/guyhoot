/// <reference types="vite/client" />
// @vitest-environment edge-runtime
import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.ts", "./**/*.js", "!./**/*.test.ts", "!./**/*.d.ts"]);
const owner = "o".repeat(48);
const look = { body: 0, eyes: 0, hat: 0 };
const ann = "ann-secret-0123456789";
const bo = "bo-secret-01234567890";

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
  await expect(t.mutation(api.games.join, { pin, id: "y".repeat(20), name: "ANN", look })).rejects.toThrow(/already/);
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
