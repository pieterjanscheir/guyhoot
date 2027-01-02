/// <reference types="vite/client" />
// @vitest-environment edge-runtime
/**
 * The same random game on the server and in one piece, as the browser plays it.
 * The server only loads a part of a game each time; nobody may be able to tell.
 */
import { convexTest } from "convex-test";
import * as fc from "fast-check";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as engine from "../src/lib/engine";
import { newQuestion } from "../src/lib/quiz";
import type { Game, Question } from "../src/lib/types";
import { api } from "./_generated/api";
import "./games"; // Now and not in the first test, so mutation testing sees who uses what.
import "./quizzes";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.ts", "./**/*.js", "!./**/*.test.ts", "!./**/*.d.ts"]);
const owner = "o".repeat(48);
const look = { body: 0, eyes: 0, hat: 0 };
const phones = ["a", "b", "d", "e"].map((c) => c.repeat(24));

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const options = ["a", "b", "c", "d"].map((id) => ({ id, text: id.toUpperCase() }));
const questions: Question[] = ([
  { type: "choice", options, correct: ["a", "b", "c"], double: true },
  { type: "estimate", target: 10 },
  { type: "cloud" },
  { type: "slide", minutes: 1 },
  { type: "text", accepted: ["owl"] },
  { type: "order", options },
  { type: "choice", options, correct: ["b"] },
  { type: "poll", options },
] satisfies Partial<Question>[]).map((q, i) => ({ ...newQuestion("text"), accepted: [], ...q, id: `q${i}`, prompt: `Question ${i}`, seconds: 20 }));

const who = fc.nat(phones.length - 1);
const step = fc.oneof(
  { weight: 12, arbitrary: fc.record({ do: fc.constant("advance" as const) }) },
  { weight: 16, arbitrary: fc.record({ do: fc.constant("answer" as const), who, pick: fc.subarray(["a", "b", "c", "d"], { minLength: 1 }), turn: fc.nat(3), text: fc.constantFrom("owl", "Owls", "9", "12", "40"), hoot: fc.boolean() }) },
  // Never at the very moment a clock runs out: that may go either way.
  { weight: 7, arbitrary: fc.record({ do: fc.constant("wait" as const), ms: fc.constantFrom(137, 5300, 33_300) }) },
  { weight: 3, arbitrary: fc.record({ do: fc.constant("join" as const), who, team: fc.option(fc.integer({ min: -1, max: 4 }), { nil: undefined }) }) },
  { weight: 1, arbitrary: fc.record({ do: fc.constant("leave" as const), who }) },
  { weight: 3, arbitrary: fc.record({ do: fc.constant("move" as const), who, to: who }) },
  { weight: 1, arbitrary: fc.record({ do: fc.constantFrom("auto" as const, "calm" as const, "roomy" as const, "dice" as const, "lock" as const, "apart" as const), on: fc.boolean() }) },
  { weight: 2, arbitrary: fc.record({ do: fc.constantFrom("teams" as const, "team" as const), who, n: fc.nat(4) }) },
  { weight: 1, arbitrary: fc.record({ do: fc.constant("length" as const), n: fc.constantFrom(0, 5) }) },
  { weight: 4, arbitrary: fc.record({ do: fc.constantFrom("accept" as const, "unaccept" as const, "count" as const, "discount" as const, "vote" as const, "more" as const, "tie" as const) }) },
);
type Step = typeof step extends fc.Arbitrary<infer S> ? S : never;

/** Clocks may differ a few milliseconds, and so may what fast answers earn. The rest may not. */
const TIMES = new Set(["phaseStartedAt", "phaseEndsAt", "createdAt", "updatedAt", "joinedAt", "correctMs", "ms", "now"]);
const still = (what: unknown): unknown => JSON.parse(JSON.stringify(what, (key, value) => (TIMES.has(key) ? undefined : key === "closedAt" ? value.length : value)));

const RUNS = Number(process.env.CHAOS_RUNS ?? 25);

it("is the same game on the server as in the browser", { timeout: 60_000 + RUNS * 500 }, async () => {
  const seen = new Set<string>();
  await fc.assert(
    fc.asyncProperty(fc.array(step, { minLength: 20, maxLength: 70 }), async (steps) => {
      const t = convexTest(schema, modules);
      await t.mutation(api.quizzes.seed, { owner });
      const quiz = { id: "all", title: "All", description: "", emoji: "x", updatedAt: 0, questions };
      await t.mutation(api.quizzes.save, { owner, quiz });
      const pin = await t.mutation(api.games.create, { owner, quizId: "all" });
      let twin: Game = engine.createGame(quiz, pin, Date.now());

      const settle = async (ms: number) => {
        await vi.advanceTimersByTimeAsync(ms);
        await t.finishInProgressScheduledFunctions();
      };
      const dueAt = () => (twin.phaseEndsAt === null ? Infinity : twin.phaseEndsAt + (twin.phase === "question" ? engine.GRACE_MS : 0));
      /** What the server did by itself in the meantime, also when a step ends right at that moment. */
      const catchUp = () => { while (dueAt() <= Date.now()) twin = engine.tick(twin, dueAt()); };
      const wait = async (ms: number) => {
        const until = Date.now() + ms;
        while (dueAt() + 20 <= until) {
          await settle(Math.max(0, dueAt() + 20 - Date.now()));
          catchUp();
        }
        await settle(until - Date.now());
        catchUp();
      };
      /** On the server, and by the rules in one go. */
      const both = (s: Step): [() => Promise<unknown>, () => Game] => {
        const now = Date.now();
        const q = engine.currentQuestion(twin);
        const questionId = q?.id ?? "none";
        const host = { owner, pin };
        const playerId = "who" in s ? phones[s.who]! : "";
        switch (s.do) {
          case "wait": return [() => wait(s.ms), () => twin];
          case "advance": return [() => t.mutation(api.games.advance, { ...host, from: { phase: twin.phase, index: twin.index } }), () => engine.moveOn(twin, now)];
          case "join": {
            const input = { id: playerId, name: `P${s.who}`, look, team: s.team };
            return [() => t.mutation(api.games.join, { pin, ...input }), () => (twin.players[playerId] ? twin : engine.join(twin, input, now))];
          }
          case "leave": return [() => t.mutation(api.games.leave, { pin, playerId }), () => engine.removePlayer(twin, playerId, now)];
          // To a phone that has no seat; that is what a new secret is.
          case "move": {
            const to = phones[s.to]!;
            return [() => t.mutation(api.games.moveSeat, { pin, from: playerId, to }), () => (twin.players[to] ? twin : engine.moveSeat(twin, playerId, to))];
          }
          case "answer": {
            const ids = q?.type === "order" ? [...options.slice(s.turn), ...options.slice(0, s.turn)].map((o) => o.id) : q?.id === "q0" ? s.pick : s.pick.slice(0, 1);
            const input = { questionId, choices: q?.options.length ? ids : [], text: q?.options.length ? "" : s.text, bigHoot: s.hoot };
            return [() => t.mutation(api.games.answer, { pin, playerId, ...input }), () => engine.answer(twin, playerId, input, now)];
          }
          case "auto": return [() => t.mutation(api.games.setAuto, { ...host, auto: s.on }), () => engine.setAuto(twin, s.on, now)];
          case "calm": return [() => t.mutation(api.games.setCalm, { ...host, calm: s.on }), () => engine.setCalm(twin, s.on)];
          case "dice": return [() => t.mutation(api.games.setDice, { ...host, dice: s.on }), () => engine.setDice(twin, s.on)];
          case "roomy": return [() => t.mutation(api.games.setRoomy, { ...host, roomy: s.on }), () => engine.setRoomy(twin, s.on)];
          case "apart": return [() => t.mutation(api.games.setApart, { ...host, apart: s.on }), () => engine.setApart(twin, s.on)];
          case "lock": return [() => t.mutation(api.games.setLocked, { ...host, locked: s.on }), () => ({ ...twin, locked: s.on })];
          case "teams": return [() => t.mutation(api.games.setTeams, { ...host, teams: s.n }), () => engine.setTeams(twin, s.n)];
          case "team": return [() => t.mutation(api.games.pickTeam, { pin, playerId, team: s.n }), () => engine.pickTeam(twin, playerId, s.n)];
          case "length": return [() => t.mutation(api.games.setLength, { ...host, length: s.n }), () => engine.setLength(twin, s.n)];
          case "more": return [() => t.mutation(api.games.extend, { ...host, index: twin.index }), () => engine.extend(twin, twin.index, now)];
          case "vote": return [() => t.mutation(api.games.voteOn, { ...host, questionId, words: ["owl", "owls", "9"] }), () => engine.voteOn(twin, questionId, ["owl", "owls", "9"], now)];
          case "tie": return [() => t.mutation(api.games.breakTie, { ...host, prompt: "How many?" }), () => engine.breakTie(twin, "How many?", now)];
          case "accept":
          case "unaccept": return [() => t.mutation(api.games.accept, { ...host, questionId, text: "Owls", undo: s.do === "unaccept" }), () => (s.do === "accept" ? engine.accept : engine.unaccept)(twin, questionId, "Owls")];
          case "count":
          case "discount": return [() => t.mutation(api.games.setCounts, { ...host, questionId, counts: s.do === "count" }), () => engine.setCounts(twin, questionId, s.do === "count")];
        }
      };

      // Without the bonus for speed, or those few milliseconds would show.
      await t.mutation(api.games.setCalm, { owner, pin, calm: true });
      twin = engine.setCalm(twin, true);
      const played = steps.filter((s) => s.do !== "calm");
      for (const s of [{ do: "join" as const, who: 0, team: undefined }, { do: "join" as const, who: 1, team: 1 }, ...played]) {
        const [server, local] = both(s);
        const earlier = twin;
        const said = await server().then(() => null, (e: { data?: string; message: string }) => e.data ?? e.message);
        const rule = (() => { try { twin = local(); return null; } catch (e) { return (e as Error).message; } })();
        expect(said, `${s.do} during ${twin.phase}`).toBe(rule);
        await settle(10);
        catchUp();

        const real = (await t.query(api.games.host, { owner, pin }))!;
        const current = engine.currentQuestion(twin)?.id ?? "";
        // During a game the big screen gets no older answers.
        const answers = twin.phase === "finished" ? twin.answers : twin.answers[current] ? { [current]: twin.answers[current] } : {};
        const given = Object.fromEntries(Object.entries(answers).filter(([, by]) => Object.keys(by).length));
        expect(still(real), `the big screen after ${s.do}`).toEqual(still({ ...twin, answers: given }));
        const question = twin.phase === "finished" ? undefined : current;
        expect({ ...(await t.query(api.games.hosted, { owner, pin })), answers: await t.query(api.games.given, { owner, pin, question }) }, "the same in two parts").toEqual(real);
        const { game: stageGame, ...stage } = (await t.query(api.games.stage, { pin }))!;
        for (const id of phones) {
          const seat = await t.query(api.games.seat, { game: stageGame, playerId: id });
          const { playerCount, teams, ...view } = (await t.query(api.games.play, { pin, playerId: id })) ?? { playerCount: 0 };
          const whole = engine.playerView(twin, id);
          if (!whole) { expect(view).toEqual({}); continue; }
          const { playerCount: count, teams: sides, ...own } = whole;
          // Nothing about the others where no screen shows it.
          const alone = twin.phase === "ready" || twin.phase === "question" || (twin.phase === "lobby" && !twin.teams);
          const strip = ({ me, ahead, ...rest }: Partial<typeof own>) => (alone ? { ...rest, me: { ...me, rank: 0 } } : { ...rest, me, ahead });
          expect(still(strip(view)), `a phone after ${s.do}`).toEqual(still(strip(own)));
          if (!alone) expect(still({ playerCount, teams })).toEqual(still({ playerCount: count, teams: sides }));
          // The same in two parts, the way phones ask it now.
          const apart = engine.seen(stage, seat!.me, seat!.mine?.question === stage.question?.id ? seat!.mine ?? undefined : undefined);
          expect(still({ ...strip(apart), playerCount: 0, teams: 0 })).toEqual(still({ ...strip(own), playerCount: 0, teams: 0 }));
          if (!alone && twin.phase !== "lobby") expect(still([apart.playerCount, apart.teams])).toEqual(still([count, sides]));
          if (twin.phase === "question") expect(seat!.mine?.question === current ? seat!.mine!.correct : null).toBeNull();
          expect(await t.query(api.games.review, { pin, playerId: id })).toEqual(still(twin.phase === "finished" ? engine.review(twin, id) : []));
        }
        if (s.do === "move" && twin !== earlier && Object.values(twin.answers).some((by) => by[phones[s.to]!])) seen.add("moved with an answer");
        seen.add(rule ? `refused ${s.do}` : `${twin.phase} ${twin.quiz.questions[twin.index]?.type ?? ""}`);
      }
    }),
    { numRuns: RUNS, seed: Number(process.env.TWIN_SEED ?? 1) },
  );
  // Or it proves less than it seems. A few games for mutation testing do not get everywhere.
  if (RUNS < 25) return;
  expect(seen).toContain("moved with an answer");
  for (const type of ["choice", "estimate", "cloud", "text"]) expect(seen).toContain(`reveal ${type}`);
});
