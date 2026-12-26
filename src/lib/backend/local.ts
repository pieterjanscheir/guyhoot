"use client";
/** Backend for trying things out: localStorage, shared between tabs of one browser. */
import { client } from "./client";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import * as engine from "../engine";
import { newId, newPin } from "../ids";
import { CHANGED_ELSEWHERE, forOthers } from "../quiz";
import { accepted, accepts, tally, type Cheer } from "../cheers";
import { addScore, cleanScore, LIST_CLOSED, possibleDeadline, publicScores, sameLine, type Score, type ScoreEntry } from "../scores";
import { remoteKey, thisBrowser } from "../seat";
import { currentLanguage, useLanguage } from "../i18n";
import { startQuizzes } from "../ready-made";
import { Damaged, device, isBlocked, parsed } from "../storage";
import type { Door, Evening, Game, GameSummary, Look, PlayerView, RemoteView, ReviewLine, Quiz } from "../types";

// Then next.config.ts should have put remote.ts here. Better no build than one that forgets every quiz.
// CI looks for these words in what a server version ships.
const WRONG_PLACE = "This version needs the server, not the storage of the browser.";
if (client) throw new Error(WRONG_PLACE);

const QUIZZES = "guyhoot:quizzes";
const gameKey = (pin: string) => `guyhoot:game:${pin}`;
const DAY = 24 * 60 * 60 * 1000;

/* ---------- storage ---------- */

const BLOCKED = "This browser may not remember anything";

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    if (isBlocked()) throw new Error(BLOCKED);
    throw new Error("This browser's storage is full. Remove a few images or quizzes.");
  }
  listeners.forEach((l) => l());
}

function read<T>(key: string): T | null {
  return parsed<T>(device.getItem(key));
}

function useStored<T>(key: string): T | null | undefined {
  const raw = useSyncExternalStore<string | null | undefined>(
    subscribe,
    () => device.getItem(key),
    () => undefined,
  );
  return useMemo(
    () => (raw === undefined ? undefined : parsed<T>(raw)),
    [raw],
  );
}

/** One writer at a time across tabs, like a Convex mutation. */
async function exclusive<T>(key: string, run: () => T): Promise<T> {
  // Web Locks need a secure context; without them we are single-tab anyway.
  if (!navigator.locks) return run();
  // Firefox reports an error thrown inside the lock as unhandled, so carry it out by hand.
  const done = await navigator.locks.request(key, async () => {
    try {
      return { value: run() };
    } catch (error) {
      return { error };
    }
  });
  if ("error" in done) throw done.error;
  return done.value;
}

/** One that got damaged must not take the others along. */
const storedGames = () =>
  (isBlocked() ? [] : Object.keys(localStorage))
    .filter((key) => key.startsWith(gameKey("")))
    .map((key) => read<Game>(key))
    .filter((game): game is Game => Array.isArray(game?.quiz?.questions) && !!game.players);

function mutateGame(pin: string, change: (game: Game) => Game): Promise<void> {
  return exclusive(gameKey(pin), () => {
    const game = read<Game>(gameKey(pin));
    if (!game) throw new Error("No game with that PIN.");
    let next = change(game);
    if (next.phase === "finished" && game.phase !== "finished")
      next = { ...next, nextPin: engine.preparedNext(game, storedGames(), Date.now()) };
    if (next !== game) write(gameKey(pin), next);
  });
}

/* ---------- quizzes ---------- */

/**
 * Null when nobody has any yet. What cannot be read is something else: with the
 * first quizzes in its place, the next save would wipe out the library.
 */
function writtenQuizzes(raw: string | null): Quiz[] | null {
  if (isBlocked()) throw new Error(BLOCKED);
  const quizzes = parsed<Quiz[]>(raw);
  if (raw !== null && !Array.isArray(quizzes)) throw new Damaged(QUIZZES);
  return quizzes;
}
const loadQuizzes = () => writtenQuizzes(device.getItem(QUIZZES)) ?? startQuizzes(currentLanguage());

export function useQuizzes(): Quiz[] | undefined {
  const raw = useSyncExternalStore<string | null | undefined>(subscribe, () => device.getItem(QUIZZES), () => undefined);
  const stored = useMemo(() => (raw === undefined ? undefined : writtenQuizzes(raw)), [raw]);
  const language = useLanguage();
  // From here on they stay what they are, also in another language.
  useEffect(() => {
    if (stored === null) void exclusive(QUIZZES, () => { if (device.getItem(QUIZZES) === null) write(QUIZZES, startQuizzes(language)); }).catch(() => {});
  }, [stored, language]);
  return useMemo(
    () =>
      stored === undefined
        ? undefined
        : [...(stored ?? startQuizzes(language))].sort((a, b) => b.updatedAt - a.updatedAt),
    [stored, language],
  );
}

export function useQuiz(id: string): Quiz | null | undefined {
  const raw = useSyncExternalStore<string | null | undefined>(subscribe, () => device.getItem(QUIZZES), () => undefined);
  const language = useLanguage();
  // Null for a damaged library too: the final screen of a game asks this, and can do without.
  return useMemo(() => {
    if (raw === undefined) return undefined;
    const all = raw === null ? startQuizzes(language) : parsed<Quiz[]>(raw);
    return (Array.isArray(all) && all.find((q) => q.id === id)) || null;
  }, [raw, language, id]);
}

export function saveQuiz(quiz: Quiz, base?: number): Promise<number> {
  return exclusive(QUIZZES, () => {
    const all = loadQuizzes();
    const existing = all.find((q) => q.id === quiz.id);
    if (existing && base !== undefined && existing.updatedAt > base) throw new Error(CHANGED_ELSEWHERE);
    const updatedAt = Math.max(Date.now(), (existing?.updatedAt ?? 0) + 1);
    write(QUIZZES, [...all.filter((q) => q.id !== quiz.id), { ...quiz, updatedAt }]);
    return updatedAt;
  });
}

export async function deleteQuiz(id: string): Promise<void> {
  // A ready-made quiz can come back under the same id, and must not be shared then.
  await unshareQuiz(id);
  return exclusive(QUIZZES, () =>
    write(QUIZZES, loadQuizzes().filter((q) => q.id !== id)),
  );
}

/* ---------- sharing ---------- */

const SHARES = "guyhoot:shares";
type Shares = Record<string, string>;

export function shareQuiz(id: string): Promise<string> {
  return exclusive(SHARES, () => {
    const shares = read<Shares>(SHARES) ?? {};
    const known = Object.keys(shares).find((share) => shares[share] === id);
    if (known) return known;
    const share = newId();
    write(SHARES, { ...shares, [share]: id });
    return share;
  });
}

export function unshareQuiz(id: string): Promise<void> {
  return exclusive(SHARES, () => {
    const all = Object.entries(read<Shares>(SHARES) ?? {});
    for (const [share, quiz] of all) if (quiz === id) for (const key of [scoresKey(share), closesKey(share)]) localStorage.removeItem(key);
    write(SHARES, Object.fromEntries(all.filter(([, quiz]) => quiz !== id)));
  });
}

const scoresKey = (share: string) => `guyhoot:scores:${share}`;
const closesKey = (share: string) => `guyhoot:closes:${share}`;

export function saveScore(share: string, score: Score): Promise<void> {
  return exclusive(scoresKey(share), () => {
    const clean = cleanScore(score);
    if (!clean) throw new Error("That score cannot be right.");
    if (!read<Shares>(SHARES)?.[share]) throw new Error("This quiz is not shared any more.");
    if ((read<number>(closesKey(share)) ?? Infinity) <= Date.now()) throw new Error(LIST_CLOSED);
    write(scoresKey(share), addScore(read<ScoreEntry[]>(scoresKey(share)) ?? [], { ...clean, player: thisBrowser(), at: Date.now() }));
  });
}

export const removeScore = (share: string, line: Score): Promise<void> => exclusive(scoresKey(share), () => {
  write(scoresKey(share), (read<ScoreEntry[]>(scoresKey(share)) ?? []).filter((s) => !sameLine(s, line)));
});

export function setCloses(id: string, at: number | null): Promise<void> {
  return exclusive(SHARES, () => {
    const share = Object.entries(read<Shares>(SHARES) ?? {}).find(([, quiz]) => quiz === id)?.[0];
    if (!share) throw new Error("This quiz is not shared any more.");
    if (at !== null && !possibleDeadline(at, Date.now())) throw new Error("Pick a day in the next month.");
    write(closesKey(share), at);
  });
}

export const useCloses = (share: string): number | null | undefined => useStored<number>(closesKey(share));

export function useScores(share: string): Score[] | undefined {
  const all = useStored<ScoreEntry[]>(scoresKey(share));
  const list = useMemo(() => publicScores(all ?? []), [all]);
  return all === undefined ? undefined : list;
}

export function useSharedIds(): string[] {
  return Object.values(useStored<Shares>(SHARES) ?? {});
}

export function useSharedQuiz(share: string): Quiz | null | undefined {
  const shares = useStored<Shares>(SHARES);
  const quiz = useQuiz(shares?.[share] ?? "");
  const shown = useMemo(() => quiz && forOthers(quiz), [quiz]);
  return shares === undefined ? undefined : shown;
}

export async function adoptQuiz(quiz: Quiz): Promise<void> {
  await saveQuiz(quiz);
}

/* ---------- hosting ---------- */

export function useHostGame(pin: string): Game | null | undefined {
  return useStored<Game>(gameKey(pin));
}

export function useRecentGames(): GameSummary[] | undefined {
  // A snapshot has to be a stable string, so summarise first and compare later.
  const raw = useSyncExternalStore<string | undefined>(
    subscribe,
    () => {
      const games = storedGames()
        .filter((g) => Object.keys(g.players).length > 0)
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, engine.RECENT_GAMES)
        .map(engine.summary);
      return JSON.stringify(games);
    },
    () => undefined,
  );
  return useMemo(() => (raw === undefined ? undefined : JSON.parse(raw)), [raw]);
}

/** Every finished game of this evening up to this one, added up. */
export function useEvening(pin: string): Evening | undefined {
  const raw = useSyncExternalStore<string | undefined>(
    subscribe,
    () => {
      const game = read<Game>(gameKey(pin));
      return game ? JSON.stringify(engine.evening(game, storedGames().map((g) => ({ ...g, players: Object.values(g.players) })))) : undefined;
    },
    () => undefined,
  );
  return useMemo(() => (raw === undefined ? undefined : JSON.parse(raw)), [raw]);
}

const withoutMedia = (game: Game): Game => ({
  ...game,
  quiz: { ...game.quiz, questions: game.quiz.questions.map(({ image: _image, clip: _clip, ...q }) => ({ ...q, options: q.options.map((o) => ({ id: o.id, text: engine.optionName({ options: q.options }, o) })) })) },
});

export async function playAgain(pin: string, _key?: string): Promise<string | null> {
  const game = read<Game>(gameKey(pin));
  if (game?.phase !== "finished") return null;
  if (game.again && engine.canJoin(read<Game>(gameKey(game.again)))) return game.again;
  const next = await createGame(game.quiz.id, game);
  await mutateGame(pin, (g) => ({ ...g, again: next }));
  return next;
}

export async function createGame(quizId: string, before?: Game): Promise<string> {
  const quiz = loadQuizzes().find((q) => q.id === quizId);
  if (!quiz) throw new Error("That quiz no longer exists.");
  const now = Date.now();
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(gameKey(""))) continue;
    const old = read<Game>(key);
    if (old && now - old.createdAt <= DAY) continue;
    localStorage.removeItem(key);
    localStorage.removeItem(cheersKey(key.slice(gameKey("").length)));
    localStorage.removeItem(opinionsKey(key.slice(gameKey("").length)));
  }
  let pin = newPin();
  while (localStorage.getItem(gameKey(pin))) pin = newPin();
  const lobby = engine.createGame(quiz, pin, now);
  const game = { ...(before ? engine.likeBefore(lobby, before, Math.random) : lobby), remote: before?.remote ?? engine.inheritedRemote(storedGames(), now) };
  const store = () => write(gameKey(pin), game);
  try {
    store();
  } catch {
    // Each game has its own copy of the pictures and sounds. One that is over can do without.
    for (const old of storedGames()) if (old.phase === "finished") write(gameKey(old.pin), withoutMedia(old));
    try {
      store();
    } catch (e) {
      // Next, one of the same quiz where nobody came in. Unless that does not help either.
      const empty = storedGames().filter((g) => g.phase === "lobby" && g.quiz.id === quizId && Object.keys(g.players).length === 0);
      if (empty.length === 0) throw e;
      for (const old of empty) localStorage.removeItem(gameKey(old.pin));
      try {
        store();
      } catch (still) {
        for (const old of empty) write(gameKey(old.pin), old);
        throw still;
      }
    }
  }
  await bringAlong(pin);
  return pin;
}

/** Points everyone who is waiting elsewhere to this game. */
async function bringAlong(pin: string) {
  const games = storedGames().filter((g) => g.pin !== pin && Object.keys(g.players).length > 0);
  for (const game of engine.leftBehind(games, Date.now()))
    await mutateGame(game.pin, (g) => ({ ...g, nextPin: pin }));
}

export async function advanceGame(pin: string, from: { phase: string; index: number }, _key?: string) {
  let started = false;
  await mutateGame(pin, (g) => {
    // A double click, or a click that raced the timer, must not skip a phase.
    if (g.phase !== from.phase || g.index !== from.index) return g;
    started = g.phase === "lobby";
    return engine.advance(g, Date.now(), started ? engine.playedBefore(g.quiz.id, storedGames(), Date.now()) : []);
  });
  if (started) await bringAlong(pin);
}
export const tickGame = (pin: string) =>
  mutateGame(pin, (g) => engine.tick(g, Date.now()));
export async function endGame(pin: string, _key?: string, next?: string) {
  await mutateGame(pin, (g) => engine.endGame(g, Date.now()));
  if (next && engine.canJoin(read<Game>(gameKey(next)))) await mutateGame(pin, (g) => ({ ...g, nextPin: next }));
}
export const setLocked = (pin: string, locked: boolean) =>
  mutateGame(pin, (g) => ({ ...g, locked }));
export const shuffleGame = (pin: string) =>
  mutateGame(pin, (g) => engine.shuffle(g, Math.random));
export const setAuto = (pin: string, auto: boolean, _key?: string) =>
  mutateGame(pin, (g) => engine.setAuto(g, auto, Date.now()));
export const voteOn = (pin: string, questionId: string, words: string[], _key?: string) =>
  mutateGame(pin, (g) => engine.voteOn(g, questionId, words, Date.now()));
export const breakTie = (pin: string, prompt: string, _key?: string) =>
  mutateGame(pin, (g) => engine.breakTie(g, prompt, Date.now()));
export const setCounts = (pin: string, questionId: string, counts: boolean, _key?: string) =>
  mutateGame(pin, (g) => engine.setCounts(g, questionId, counts));
export const acceptAnswer = (pin: string, questionId: string, text: string, undo = false, _key?: string) =>
  mutateGame(pin, (g) => (undo ? engine.unaccept : engine.accept)(g, questionId, text));
export const extendQuestion = (pin: string, index: number, _key?: string) =>
  mutateGame(pin, (g) => engine.extend(g, index, Date.now()));
export const setApart = (pin: string, apart: boolean) =>
  mutateGame(pin, (g) => engine.setApart(g, apart));
export const setLength = (pin: string, length: number) =>
  mutateGame(pin, (g) => engine.setLength(g, length));
export const setDice = (pin: string, dice: boolean) =>
  mutateGame(pin, (g) => engine.setDice(g, dice));
export const setRoomy = (pin: string, roomy: boolean) =>
  mutateGame(pin, (g) => engine.setRoomy(g, roomy));

export const setCalm = (pin: string, calm: boolean) =>
  mutateGame(pin, (g) => engine.setCalm(g, calm));

export const setTeams = (pin: string, teams: number) =>
  mutateGame(pin, (g) => engine.setTeams(g, teams));
export const pickTeam = (pin: string, playerId: string, team: number) =>
  mutateGame(pin, (g) => engine.pickTeam(g, playerId, team));
export async function moveSeat(pin: string, from: string): Promise<string> {
  const to = newId();
  await mutateGame(pin, (g) => engine.moveSeat(g, from, to));
  return to;
}
export const removePlayer = (pin: string, playerId: string) =>
  mutateGame(pin, (g) => engine.removePlayer(g, playerId, Date.now()));

/* ---------- playing ---------- */

export function usePlayerGame(
  pin: string,
  playerId: string | null,
): PlayerView | null | undefined {
  const game = useStored<Game>(gameKey(pin));
  const target = useStored<Game>(gameKey(game?.nextPin ?? ""));
  return useMemo(() => {
    const view = game && (playerId ? engine.playerView(game, playerId) : null);
    return view?.nextPin && !engine.canJoin(target) ? { ...view, nextPin: undefined } : view;
  }, [game, target, playerId]);
}

export function useTeamSizes(pin: string): number[] | undefined {
  const game = useStored<Game>(gameKey(pin));
  return useMemo(() => game ? engine.teamSizes(game.teams ?? 0, Object.values(game.players)) : undefined, [game]);
}

export function useReview(pin: string, playerId: string): ReviewLine[] | undefined {
  const game = useStored<Game>(gameKey(pin));
  return useMemo(() => (game ? engine.review(game, playerId) : undefined), [game, playerId]);
}

/** Lets the join form check a PIN before asking for a name. */
export function useDoor(pin: string): Door | null | undefined {
  const game = useStored<Game>(gameKey(pin));
  const next = useStored<Game>(gameKey(game?.nextPin ?? ""));
  return game && engine.door(game, next);
}

export async function joinGame(
  pin: string,
  input: { name: string; look: Look; bot?: boolean; team?: number },
): Promise<string> {
  const id = newId();
  await mutateGame(pin, (g) => engine.join(g, { id, ...input }, Date.now()));
  return id;
}

export const answerQuestion = (
  pin: string,
  playerId: string,
  input: { questionId: string; choices: string[]; text: string; bigHoot: boolean },
) => mutateGame(pin, (g) => engine.answer(g, playerId, input, Date.now()));

/* ---------- the host's phone ---------- */

export const inviteRemote = (pin: string) =>
  mutateGame(pin, (g) => ({ ...g, remoteCode: newId(), remoteCodeAt: Date.now() }));

/** Closes the invitation. Whoever just used it stays. */
export const withdrawRemote = (pin: string) =>
  mutateGame(pin, (g) => ({ ...g, remoteCode: undefined }));

/** From every game, also finished ones: a later game takes the phone over from those. */
export async function dropRemote(_pin: string): Promise<void> {
  for (const { pin } of storedGames()) await mutateGame(pin, (g) => ({ ...g, remote: undefined, remoteCode: undefined }));
}

export async function claimRemote(pin: string, code: string): Promise<void> {
  const remote = remoteKey();
  let fresh = false;
  await mutateGame(pin, (g) => {
    fresh = engine.claims(g, code, remote, Date.now());
    return fresh ? { ...g, remote, remoteCode: undefined } : g;
  });
  if (!fresh) return;
  for (const other of storedGames())
    if (engine.isTonight(other, Date.now())) await mutateGame(other.pin, (g) => ({ ...g, remote }));
}

export function useRemoteGame(pin: string): RemoteView | null | undefined {
  // A snapshot has to be a stable string, as in useRecentGames.
  const raw = useSyncExternalStore<string | undefined>(
    subscribe,
    () => {
      const game = read<Game>(gameKey(pin));
      if (!game || game.remote !== remoteKey()) return "null";
      const waiting = game.phase === "lobby" || game.phase === "finished";
      return JSON.stringify({ ...engine.remoteView(game), nextPin: waiting ? engine.remoteNext(game, storedGames(), Date.now()) : undefined });
    },
    () => undefined,
  );
  return useMemo(() => (raw === undefined ? undefined : JSON.parse(raw)), [raw]);
}

/* ---------- reactions ---------- */

const cheersKey = (pin: string) => `guyhoot:cheers:${pin}`;
type Latest = Record<string, Omit<Cheer, "player">>;

/** Next to the game instead of in it, so a reaction does not rewrite a whole game. */
export async function sendCheer(pin: string, player: string, kind: number): Promise<void> {
  const game = read<Game>(gameKey(pin));
  const all = read<Latest>(cheersKey(pin)) ?? {};
  const at = Date.now();
  if (game?.players[player] && accepts(game.phase, kind, all[player]?.at, at)) write(cheersKey(pin), { ...all, [player]: { kind, at } });
}

const opinionsKey = (pin: string) => `guyhoot:opinions:${pin}`;

export async function giveOpinion(pin: string, player: string, opinion: number): Promise<void> {
  const game = read<Game>(gameKey(pin));
  if (game?.players[player] && accepted(game.phase, opinion)) write(opinionsKey(pin), { ...read<Record<string, number>>(opinionsKey(pin)), [player]: opinion });
}

/** How many gave each opinion. Nothing yet while loading. */
export function useOpinions(pin: string): number[] | undefined {
  const all = useStored<Record<string, number>>(opinionsKey(pin));
  return useMemo(() => (all === undefined ? undefined : tally(Object.values(all ?? {}))), [all]);
}

/** The latest reaction of everyone. */
export function useCheers(pin: string): Cheer[] | undefined {
  const all = useStored<Latest>(cheersKey(pin));
  const list = useMemo(() => Object.entries(all ?? {}).map(([player, cheer]) => ({ player, ...cheer })), [all]);
  return all === undefined ? undefined : list;
}

export const serverNow = () => Date.now();

/* ---------- other devices ---------- */

/** Browser storage cannot be shared, so there is no link to give. */
export const libraryLink = (): string | null => null;
export const offeredLibrary = (): string | null => null;
export const previousLibraries = (): string[] => [];
export function openLibrary(_key: string) {}
