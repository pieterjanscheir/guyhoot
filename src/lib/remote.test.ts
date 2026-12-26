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
    { ...base, id: "2", type: "text", prompt: "Which bird?", accepted: ["Owl"], note: "It hoots.", cue: "Do the sound" },
  ],
};
const game: Game = e.join(e.createGame(quiz, "123456", 0), { id: "Ann", name: "Ann", look: { body: 0, eyes: 0, hat: 0 } }, 0);

it("shows the answer at once, and what comes after", () => {
  expect(e.remoteView(game)).toMatchObject({ phase: "lobby", players: 1, answered: 0, question: null, upNext: "Round one", total: 2 });
  expect(e.remoteView({ ...game, phase: "question", index: 0 })).toMatchObject({ question: { type: "slide", answers: [] }, upNext: "Which bird?" });
  const second: Game = { ...game, phase: "question", index: 1, phaseEndsAt: 10_000 };
  expect(e.remoteView(second)).toMatchObject({ answered: 0, phaseEndsAt: 10_000, question: { prompt: "Which bird?", answers: ["Owl"], note: "It hoots.", cue: "Do the sound" }, upNext: undefined });
  const input = { questionId: "2", choices: [], text: "owl", bigHoot: false };
  expect(e.remoteView(e.submitAnswer(second, "Ann", input, 5000)).answered).toBe(1);
  expect(e.remoteView({ ...game, phase: "finished", index: 0 }).upNext).toBeUndefined();
});

it("lists what else was typed, once the answer is out", () => {
  const asked: Game = ["Bo", "Cas", "Dee"].reduce((g, id) => e.join(g, { id, name: id, look: { body: 0, eyes: 0, hat: 0 } }, 0), { ...game, phase: "question", index: 1, phaseEndsAt: 10_000 } as Game);
  const said = Object.entries({ Ann: "owl", Bo: "Bat", Cas: "bat!", Dee: "Wren" }).reduce((g, [id, text]) => e.submitAnswer(g, id, { questionId: "2", choices: [], text, bigHoot: false }, 5000), asked);
  expect(e.remoteView(said).others).toEqual([]);
  const open = e.advance(said, 6000);
  expect(e.remoteView(open).others.map((o) => [o.text, o.count])).toEqual([["Bat", 2], ["Wren", 1]]);
  expect(e.remoteView(e.accept(open, "2", "Bat")).others.map((o) => o.text)).toEqual(["Wren"]);
});

it("names the last ones who still have to answer", () => {
  let g: Game = ["Bo", "Cas", "Dee", "Eva"].reduce((all, id) => e.join(all, { id, name: id, look: { body: 0, eyes: 0, hat: 0 } }, 0), { ...game, phase: "question", index: 1, phaseEndsAt: 10_000 } as Game);
  const seen = [e.stragglers(g)];
  for (const id of ["Ann", "Bo", "Cas", "Dee"]) {
    g = e.submitAnswer(g, id, { questionId: "2", choices: [], text: "x", bigHoot: false }, 5000);
    seen.push(e.stragglers(g));
  }
  expect(seen).toEqual([[], [], [], ["Dee", "Eva"], ["Eva"]]);
  expect(e.remoteView(g).waitingFor).toEqual(["Eva"]);
  expect(e.stragglers(e.advance(g, 6000))).toEqual([]);
  expect(e.stragglers({ ...g, index: 0 })).toEqual([]);
  expect(JSON.stringify(e.playerView(g, "Ann"))).not.toContain("Eva");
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
  const lobby = { phase: "lobby" as const, createdAt: 0, phaseStartedAt: 0 };
  const over = { phase: "finished" as const, createdAt: 0, phaseStartedAt: 10 * HOUR };
  expect(e.inheritedRemote([{ ...lobby, remote: key }], 12 * HOUR - 1)).toBe(key);
  expect(e.inheritedRemote([{ ...lobby, remote: key }], 12 * HOUR)).toBeUndefined();
  // Made in the afternoon, played at night.
  expect(e.inheritedRemote([{ ...over, remote: key }], 16 * HOUR - 1)).toBe(key);
  expect(e.inheritedRemote([{ ...over, remote: key }], 16 * HOUR)).toBeUndefined();
  expect(e.inheritedRemote([], 0)).toBeUndefined();
  expect(e.inheritedRemote([{ ...lobby, remote: "old", createdAt: 1 }, { ...lobby, remote: key, createdAt: 2 }, { ...lobby, createdAt: 3 }], 9)).toBe(key);
});

it("follows the host to the next game", () => {
  const at = (pin: string, createdAt: number, extra: Partial<Game> = {}) => ({ pin, createdAt, phaseStartedAt: createdAt, phase: "lobby" as const, remote: key, ...extra });
  const here = { pin: "0", phase: "finished" as Game["phase"], remote: key, createdAt: 10 };
  const next = (others: ReturnType<typeof at>[], from: Partial<Game> = {}) => e.remoteNext({ ...here, ...from }, others, 100);
  expect(next([at("1", 5), at("2", 20), at("3", 30), at("4", 25)])).toBe("3");
  expect(next([at("1", 5), at("2", 20), at("3", 30)], { nextPin: "1" })).toBe("1");
  expect(next([at("1", 5), at("0", 20)])).toBeUndefined();
  // Back to an earlier round, once that is what the room plays.
  expect(next([at("1", 5, { phase: "question" })], { phase: "lobby" })).toBe("1");
  expect(next([at("1", 5)], { phase: "lobby" })).toBeUndefined();
  expect(next([at("1", 5, { phase: "question" })])).toBeUndefined();
  expect(next([at("2", 20, { remote: "someone else" }), at("3", 30, { phase: "finished" })], { nextPin: "3" })).toBeUndefined();
  expect(next([at("2", 20, { remote: undefined })], { remote: undefined })).toBeUndefined();
});

it("names the next step", () => {
  const step = (phase: Game["phase"], index = 0, plain = false) => nextStep({ phase, index, total: 2, scored: !plain });
  expect([step("lobby"), step("ready"), step("question"), step("reveal"), step("reveal", 0, true), step("reveal", 1), step("reveal", 1, true), step("standings"), step("finished")])
    .toEqual(["Start", "Skip ahead", "Close question", "Standings", "Next", "Final results", "Final results", "Next question", null]);
});
