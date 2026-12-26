/// <reference types="vite/client" />
// @vitest-environment edge-runtime
/** Random evenings with impatient hosts, forgetful phones and strangers. Whatever happens, some things must hold. */
import { convexTest } from "convex-test";
import * as fc from "fast-check";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { correctLabels, isScored } from "../src/lib/engine";
import { api } from "./_generated/api";
import "./games"; // Now and not in the first test, so mutation testing sees who uses what.
import "./quizzes";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.ts", "./**/*.js", "!./**/*.test.ts", "!./**/*.d.ts"]);
const owner = "o".repeat(48);
const stranger = "9".repeat(24);
const remote = "f".repeat(24);
const code = "c".repeat(24);
const look = { body: 0, eyes: 0, hat: 0 };
const phones = ["a", "b", "d", "e"].map((c) => c.repeat(24));

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const who = fc.integer({ min: 0, max: phones.length - 1 });
const step = fc.oneof(
  { weight: 5, arbitrary: fc.record({ do: fc.constant("advance" as const), by: fc.constantFrom(owner, owner, remote, stranger) }) },
  { weight: 8, arbitrary: fc.record({ do: fc.constant("answer" as const), who, pick: fc.nat(5), text: fc.constantFrom("", "brussels", "366", "x"), hoot: fc.boolean() }) },
  { weight: 3, arbitrary: fc.record({ do: fc.constant("wait" as const), ms: fc.constantFrom(100, 4000, 21_000) }) },
  { weight: 2, arbitrary: fc.record({ do: fc.constant("join" as const), who }) },
  { weight: 1, arbitrary: fc.record({ do: fc.constant("leave" as const), who }) },
  { weight: 1, arbitrary: fc.record({ do: fc.constantFrom("lock" as const, "auto" as const, "calm" as const), on: fc.boolean() }) },
  { weight: 1, arbitrary: fc.record({ do: fc.constantFrom("claim" as const, "drop" as const, "more" as const, "accept" as const, "count" as const, "discount" as const, "steal" as const) }) },
);

const RUNS = Number(process.env.CHAOS_RUNS ?? 25);

it("keeps answers secret, scores sane and strangers out, in any order of events", { timeout: 60_000 + RUNS * 500 }, async () => {
  await fc.assert(
    fc.asyncProperty(fc.array(step, { minLength: 10, maxLength: 60 }), async (steps) => {
      const t = convexTest(schema, modules);
      await t.mutation(api.quizzes.seed, { owner });
      const pin = await t.mutation(api.games.create, { owner, quizId: "sample-belgium" });
      const game = async () => (await t.query(api.games.host, { owner, pin }))!;
      const run = async (s: (typeof steps)[number]) => {
        const g = await game();
        const q = g.quiz.questions[g.index];
        switch (s.do) {
          case "advance": return t.mutation(api.games.advance, { owner: s.by, pin, from: { phase: g.phase, index: g.index } });
          case "join": return t.mutation(api.games.join, { pin, id: phones[s.who]!, name: `P${s.who}`, look });
          case "leave": return t.mutation(api.games.leave, { pin, playerId: phones[s.who]! });
          case "wait": {
            await vi.advanceTimersByTimeAsync(s.ms);
            return t.finishInProgressScheduledFunctions();
          }
          case "answer": return t.mutation(api.games.answer, {
            pin, playerId: phones[s.who]!, questionId: q?.id ?? "none", text: q?.options.length ? "" : s.text,
            choices: q?.options.length ? [q.options[s.pick % q.options.length]!.id] : [], bigHoot: s.hoot,
          });
          case "lock": return t.mutation(api.games.setLocked, { owner, pin, locked: s.on });
          case "auto": return t.mutation(api.games.setAuto, { owner, pin, auto: s.on });
          case "calm": return t.mutation(api.games.setCalm, { owner, pin, calm: s.on });
          case "more": return t.mutation(api.games.extend, { owner, pin, index: g.index });
          case "count":
          case "discount": return t.mutation(api.games.setCounts, { owner, pin, questionId: q?.id ?? "none", counts: s.do === "count" });
          case "accept": return t.mutation(api.games.accept, { owner, pin, questionId: q?.id ?? "none", text: "x" });
          case "drop": return t.mutation(api.games.dropRemote, { owner, pin });
          case "claim":
            await t.mutation(api.games.inviteRemote, { owner, pin, code });
            return t.mutation(api.games.claimRemote, { pin, code, key: remote });
          case "steal": return t.mutation(api.games.claimRemote, { pin, code: "0".repeat(24), key: stranger });
        }
      };
      let before = await game();
      for (const s of steps) {
        // A refusal is a rule, with a text for people. Anything else is a crash.
        await run(s).catch((e: Error) => { expect(e.constructor.name, String(e.stack)).toBe("ConvexError"); });
        const now = await game();
        expect(now.index).toBeGreaterThanOrEqual(before.index);
        if (("by" in s && s.by === stranger) || s.do === "steal") expect(now).toEqual(before);
        expect(now.remote).not.toBe(stranger);
        expect(await t.query(api.games.remote, { pin, key: stranger })).toBeNull();
        expect(await t.query(api.games.remoteNext, { pin, key: stranger })).toBeNull();
        const q = now.quiz.questions[now.index];
        for (const id of phones) {
          const view = await t.query(api.games.play, { pin, playerId: id });
          expect(view === null).toBe(!now.players[id]);
          if (!view) continue;
          expect(view.me.score).toBeGreaterThanOrEqual(0);
          expect(view.me.correctCount).toBeLessThanOrEqual(now.index + 1);
          const text = JSON.stringify(view);
          for (const secret of [owner, remote, code, ...phones]) expect(text).not.toContain(secret);
          if (now.phase === "ready" || now.phase === "question") {
            expect(view.result).toBeNull();
            // The answer may only be there as one of the options.
            const bare = JSON.stringify({ ...view, question: { ...view.question, options: [] }, myAnswer: null });
            if (q && isScored(q)) for (const right of correctLabels(q)) if (right.length > 3) expect(bare).not.toContain(right);
          }
          if (now.phase !== "finished") expect(await t.query(api.games.review, { pin, playerId: id })).toEqual([]);
        }
        before = now;
      }
    }),
    { numRuns: RUNS },
  );
});
