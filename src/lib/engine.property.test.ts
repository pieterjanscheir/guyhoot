/**
 * Plays thousands of random games. Whatever players and hosts do, in whatever
 * order, these things must stay true.
 */
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import * as e from "./engine";
import { duplicateQuiz, newQuestion, parseQuizFile } from "./quiz";
import { parseQuizText } from "./quiz-text";
import { readyMadeQuizzes } from "./ready-made";
import type { Game, Phase } from "./types";

const look = { body: 0, eyes: 0, hat: 0 };
const ids = ["p0", "p1", "p2", "p3", "p4"];
const id = fc.constantFrom(...ids);
const action = fc.oneof(
  { weight: 2, arbitrary: fc.record({ do: fc.constant("join" as const), id }) },
  { weight: 6, arbitrary: fc.record({ do: fc.constant("answer" as const), id, pick: fc.nat(6), text: fc.oneof(fc.string(), fc.double().map(String), fc.constant("12")), bigHoot: fc.boolean() }) },
  { weight: 8, arbitrary: fc.record({ do: fc.constant("advance" as const) }) },
  { weight: 5, arbitrary: fc.record({ do: fc.constant("tick" as const) }) },
  { weight: 1, arbitrary: fc.record({ do: fc.constant("remove" as const), id }) },
  { weight: 1, arbitrary: fc.record({ do: fc.constant("auto" as const), on: fc.boolean() }) },
  { weight: 1, arbitrary: fc.record({ do: fc.constant("teams" as const), n: fc.nat(5) }) },
  { weight: 1, arbitrary: fc.record({ do: fc.constant("team" as const), id, n: fc.integer({ min: -1, max: 5 }) }) },
  { weight: 1, arbitrary: fc.record({ do: fc.constant("shuffle" as const) }) },
  { weight: 1, arbitrary: fc.record({ do: fc.constant("extend" as const) }) },
  { weight: 2, arbitrary: fc.record({ do: fc.constantFrom("accept" as const, "unaccept" as const), text: fc.constantFrom("12", "") }) },
);
type Action = typeof action extends fc.Arbitrary<infer A> ? A : never;

function apply(g: Game, a: Action, now: number): Game {
  const q = e.currentQuestion(g);
  switch (a.do) {
    case "join": return g.players[a.id] ? g : e.join(g, { id: a.id, name: a.id, look }, now);
    case "answer": return e.answer(g, a.id, { questionId: q?.id ?? "none", choices: q?.type === "order" ? [...q.options.slice(a.pick), ...q.options.slice(0, a.pick)].map((o) => o.id) : [q?.options[a.pick]?.id ?? "unknown"], text: a.text, bigHoot: a.bigHoot }, now);
    case "advance": return e.advance(g, now);
    case "tick": return e.tick(g, now);
    case "remove": return e.removePlayer(g, a.id, now);
    case "auto": return e.setAuto(g, a.on, now);
    case "teams": return e.setTeams(g, a.n);
    case "team": return e.pickTeam(g, a.id, a.n);
    case "accept": return e.accept(g, q?.id ?? "none", a.text);
    case "unaccept": return e.unaccept(g, q?.id ?? "none", a.text);
    case "extend": return e.extend(g, g.index, now);
    case "shuffle": return e.shuffle(g, () => 0.3);
  }
}

const after: Record<Phase, Phase[]> = {
  lobby: ["ready", "reveal"], ready: ["question"], question: ["reveal"], reveal: ["standings", "ready", "finished"], standings: ["ready", "reveal"], finished: [],
};

function check(before: Game, g: Game) {
  if (g.phase !== before.phase) expect(after[before.phase]).toContain(g.phase);
  expect(g.index - before.index).toBeGreaterThanOrEqual(0);
  expect(g.index - before.index).toBeLessThanOrEqual(1);
  expect(g.index).toBeLessThan(g.quiz.questions.length);
  for (const p of Object.values(g.players)) {
    expect(Number.isSafeInteger(p.score) && p.score >= 0, `score ${p.score}`).toBe(true);
    expect(p.correctCount).toBeLessThanOrEqual(g.index + 1);
    expect(p.bestStreak).toBeGreaterThanOrEqual(p.streak);
    // Nobody spends the Big Hoot twice.
    expect(Object.values(g.answers).filter((given) => given[p.id]?.bigHoot).length).toBeLessThanOrEqual(1);
    if (g.teams) expect(p.team).toBeLessThan(g.teams);
  }
  for (const given of Object.values(g.answers))
    for (const player of Object.keys(given)) expect(g.players[player]).toBeDefined();
  const ranks = e.ranking(g);
  ranks.forEach((r, i) => i && expect(r.player.score).toBeLessThanOrEqual(ranks[i - 1]!.player.score));
  // The host never gets stuck: a screen without a clock always has a way on.
  if (g.phase !== "finished" && Object.keys(g.players).length) expect(e.advance(g, 1)).not.toBe(g);
}

/** Short enough for random clicking to reach the end. */
const shortQuiz = fc.constantFrom(...readyMadeQuizzes).chain((quiz) =>
  fc.shuffledSubarray(quiz.questions, { minLength: 1, maxLength: 2 }).chain((questions) =>
    // A slide somewhere, also first or last.
    fc.option(fc.nat(questions.length)).map((at) => ({ ...quiz, questions: at === null ? questions : questions.toSpliced(at, 0, { ...newQuestion("slide"), prompt: "Round two" }) })),
  ),
);

/** What a phone may know before the answer is on the big screen. */
function checkSecrets(g: Game) {
  const q = e.currentQuestion(g);
  if (!q || (g.phase !== "ready" && g.phase !== "question")) return;
  expect(e.stageOf(g)).toMatchObject({ solution: null, scores: [], closedAt: undefined });
  for (const player of Object.keys(g.players)) {
    const view = e.playerView(g, player)!;
    expect(view.result).toBeNull();
    for (const secret of ["correct", "accepted", "target", "note", "cue"]) expect(view.question).not.toHaveProperty(secret);
    if (g.phase === "ready") expect(view.question!.options).toEqual([]);
  }
}

describe("random games", () => {
  it("keep every rule, whatever happens in whatever order", () => {
    const reached = new Set<Phase>();
    fc.assert(
      fc.property(shortQuiz, fc.array(fc.tuple(action, fc.nat(9000)), { maxLength: 120 }), (quiz, steps) => {
        let g = e.join(e.createGame(quiz, "123456", 0), { id: "p0", name: "p0", look }, 0);
        let now = 0;
        for (const [a, wait] of steps) {
          now += wait;
          const copy = JSON.stringify(g);
          let next = g;
          try {
            next = apply(g, a, now);
          } catch (error) {
            // Refusals are fine, crashes are not.
            if (!(error instanceof e.GameError)) throw error;
          }
          expect(JSON.stringify(g), "a rule changed its input").toBe(copy);
          check(g, next);
          checkSecrets(next);
          g = next;
          reached.add(g.phase);
        }
        const done = e.endGame(g, now);
        expect(done.phase).toBe("finished");
        e.awards(done);
        e.summary(done);
        for (const r of e.report(done)) expect(r.correct).toBeLessThanOrEqual(r.present);
      }),
      { numRuns: 400 },
    );
    expect([...reached].sort()).toEqual(["finished", "lobby", "question", "ready", "reveal", "standings"]);
  });

  it("end by themselves on autopilot, even when nobody answers", () => {
    for (const quiz of readyMadeQuizzes) {
      let g = e.join(e.createGame(quiz, "1", 0), { id: "p0", name: "p0", look }, 0);
      g = e.advance(e.setAuto(g, true, 0), 0);
      for (let i = 0; i < quiz.questions.length * 4 && g.phase !== "finished"; i++) g = e.tick(g, g.phaseEndsAt! + e.GRACE_MS);
      expect(g.phase).toBe("finished");
      expect(g.closedAt).toHaveLength(quiz.questions.length);
    }
  });
});

describe("text from people", () => {
  it("compares answers the same way every time", () => {
    fc.assert(fc.property(fc.string({ unit: "grapheme" }), (s) => {
      const once = e.normalise(s);
      expect(e.normalise(once)).toBe(once);
      expect(e.normalise(`  ${s.toUpperCase()} `)).toBe(e.normalise(s.toUpperCase()));
    }));
  });

  it("can be pasted as questions without a crash, and what is accepted can be saved", () => {
    const line = fc.oneof(fc.string({ unit: "grapheme" }), fc.constantFrom("", "", "true", "false", "* a", "- b", "= c", "# d", "~ 12 km", "~ 1.000,5", "! 20 double", "> note", "% cue", "```", "1. Q?", "2) R?"));
    const block = fc.constantFrom("1. Q?\ntrue", "2. R?\ntrue", "3. S?\ntrue", "24. December?\ntrue", "T?\ntrue");
    fc.assert(fc.property(fc.array(block, { maxLength: 9 }), (blocks) => {
      expect(parseQuizText(blocks.join("\n\n"))).toMatchObject({ problems: [], questions: { length: blocks.length } });
    }));
    fc.assert(fc.property(fc.array(line, { maxLength: 30 }), (lines) => {
      const { questions } = parseQuizText(lines.join("\n"));
      const quiz = { id: "q", title: "T", description: "", emoji: "x", updatedAt: 0, questions };
      // Only slides is fine to paste, but not a quiz by itself, hence one real question.
      expect(e.quizProblems({ ...quiz, questions: [...questions, ...parseQuizText("Q?\ntrue").questions] })).toEqual([]);
      expect(parseQuizFile(JSON.stringify(quiz))[0]!.questions.map((q) => q.prompt)).toEqual(questions.map((q) => q.prompt));
      expect(duplicateQuiz(quiz, "Copy").questions).toHaveLength(questions.length);
    }), { numRuns: 1000 });
  });

  it("never crashes the import of a quiz file with anything but a clear refusal", () => {
    const question = fc.record({ type: fc.constantFrom("choice", "boolean", "text", "poll", "estimate", "slide", "x"), prompt: fc.anything(), options: fc.anything(), correct: fc.anything(), accepted: fc.anything(), target: fc.anything(), image: fc.anything() }, { requiredKeys: ["type"] });
    fc.assert(fc.property(fc.record({ title: fc.oneof(fc.string(), fc.anything()), emoji: fc.anything(), questions: fc.oneof(fc.array(question), fc.anything()) }), (raw) => {
      let json: string | undefined;
      try { json = JSON.stringify(raw); } catch { return; }
      try {
        e.quizProblems(parseQuizFile(json)[0]!);
      } catch (error) {
        expect((error as Error).message).toBe("That file is not a quiz from this app.");
      }
    }), { numRuns: 1000 });
  });
});
