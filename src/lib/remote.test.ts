/** The host's phone as a remote control. */
import { expect, it } from "vitest";
import { nextStep } from "../components/next-step";
import * as e from "./engine";
import type { Game, Quiz } from "./types";

const HOUR = 3600_000;
const key = "a".repeat(24);
const base = { double: false, accepted: [], correct: [], options: [], seconds: 10 };
const quiz: Quiz = {
  id: "q", title: "T", description: "", emoji: "x", updatedAt: 0,
  questions: [
    { ...base, id: "1", type: "slide", prompt: "Round one" },
    { ...base, id: "2", type: "text", prompt: "Which bird?", accepted: ["Owl"], note: "It hoots." },
  ],
};
const game: Game = e.join(e.createGame(quiz, "123456", 0), { id: "Ann", name: "Ann", look: { body: 0, eyes: 0, hat: 0 } }, 0);

it("shows the answer at once, and what comes after", () => {
  expect(e.remoteView(game)).toMatchObject({ phase: "lobby", players: 1, answered: 0, question: null, upNext: "Round one", total: 2 });
  expect(e.remoteView({ ...game, phase: "question", index: 0 })).toMatchObject({ question: { type: "slide", answers: [] }, upNext: "Which bird?" });
  const second: Game = { ...game, phase: "question", index: 1, phaseEndsAt: 10_000 };
  expect(e.remoteView(second)).toMatchObject({ answered: 0, phaseEndsAt: 10_000, question: { prompt: "Which bird?", answers: ["Owl"], note: "It hoots." }, upNext: undefined });
  const input = { questionId: "2", choices: [], text: "owl", bigHoot: false };
  expect(e.remoteView(e.submitAnswer(second, "Ann", input, 5000)).answered).toBe(1);
  expect(e.remoteView({ ...game, phase: "finished", index: 0, nextPin: "654321" })).toMatchObject({ upNext: undefined, nextPin: "654321" });
});

it("never tells a player about it", () => {
  const view = JSON.stringify(e.playerView({ ...game, remote: "the-key", remoteCode: "the-code" }, "Ann"));
  expect(view).not.toMatch(/the-key|the-code/);
});

it("lets one phone in per code, for ten minutes", () => {
  const code = "c".repeat(24);
  const invited = { phase: "lobby" as const, remoteCode: code, remoteCodeAt: 1000 };
  expect(e.claims(invited, code, key, 1000 + HOUR / 6 - 1)).toBe(true);
  // Whoever is in changes nothing, whatever the code.
  expect(e.claims({ ...invited, remote: key }, code, key, 1000)).toBe(false);
  const refused = (extra: Partial<Game>, given = code, who = key, now = 1000) =>
    expect(() => e.claims({ ...invited, ...extra }, given, who, now)).toThrow(/does not work any more/);
  refused({}, code, key, 1000 + HOUR / 6);
  refused({ phase: "finished" });
  refused({ remote: "b".repeat(24), remoteCode: undefined });
  refused({}, "d".repeat(24));
  refused({}, code, "short");
  refused({}, code, `${key}a`);
  refused({ remoteCode: undefined }, "");
  refused({ remoteCodeAt: undefined }, code, key, HOUR);
});

it("keeps the phone for one evening", () => {
  expect(e.inheritedRemote({ remote: key, createdAt: 0 }, 6 * HOUR - 1)).toBe(key);
  expect(e.inheritedRemote({ remote: key, createdAt: 0 }, 6 * HOUR)).toBeUndefined();
  expect(e.inheritedRemote(null, 0)).toBeUndefined();
  expect(e.sameEvening({ phase: "lobby", createdAt: 0 }, 6 * HOUR - 1)).toBe(true);
  expect(e.sameEvening({ phase: "lobby", createdAt: 0 }, 6 * HOUR)).toBe(false);
  expect(e.sameEvening({ phase: "finished", createdAt: 0 }, 1)).toBe(false);
});

it("names the next step", () => {
  const step = (phase: Game["phase"], index = 0, slide = false) => nextStep({ phase, index, total: 2, slide });
  expect([step("lobby"), step("ready"), step("question"), step("reveal"), step("reveal", 0, true), step("reveal", 1), step("reveal", 1, true), step("standings"), step("finished")])
    .toEqual(["Start", "Skip ahead", "Close question", "Standings", "Next", "Final results", "Final results", "Next question", null]);
});
