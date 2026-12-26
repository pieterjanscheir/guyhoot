"use client";
/** Backend on Convex. Same exports as ./local. */
import { useQuery } from "convex/react";
import { patiently } from "@/lib/patience";
import type { Cheer } from "../cheers";
import type { FunctionArgs, FunctionReference, FunctionReturnType } from "convex/server";
import { ConvexError } from "convex/values";
import { useEffect, useMemo, useState } from "react";
import { api } from "../../../convex/_generated/api";
import type { Score } from "../scores";
import { seen } from "../engine";
import { remoteKey, thisBrowser } from "../seat";
import { newId } from "../ids";
import type { Door, Evening, Game, GameSummary, Look, PlayerView, Quiz, RemoteView, ReviewLine } from "../types";
import { currentLanguage } from "../i18n";
import { client } from "./client";

/** Anything that is not a rule telling the user no. */
class ServerTrouble extends Error {}

async function mutate<M extends FunctionReference<"mutation">>(
  fn: M,
  args: FunctionArgs<M>,
): Promise<FunctionReturnType<M>> {
  try {
    return await client!.mutation(fn, args);
  } catch (e) {
    if (e instanceof ConvexError) throw new Error(String(e.data), { cause: e });
    console.error(e);
    throw new ServerTrouble("The server did not respond as expected. Try again.", { cause: e });
  }
}

/* ---------- owner ---------- */

/** There are no accounts: a secret kept in this browser owns its quizzes and games. */
const OWNER = "guyhoot:owner";

let current: string | null = null;

/** Read once per tab: another tab switching library must not redirect what this one saves. */
function ownerKey(): string {
  current ??= localStorage.getItem(OWNER);
  if (!current) {
    // Store it first: a key that only lives in memory loses the library at the next reload.
    const fresh = newId() + newId();
    localStorage.setItem(OWNER, fresh);
    current = fresh;
  }
  return current;
}

/** A private link that opens this library elsewhere. The key sits after the #, so it never reaches a server log. */
export const libraryLink = (): string | null => `${location.origin}/library#key=${ownerKey()}`;

const PREVIOUS = "guyhoot:previous-owners";

/**
 * The key in the address bar, if it belongs to another library than the one in
 * this browser. Removes it from the bar: the screen may be on a projector.
 */
export function offeredLibrary(): string | null {
  const key = /^#key=([0-9a-f]{48})$/.exec(location.hash)?.[1];
  if (!key) return null;
  // Next keeps its own state there; without it the Back button breaks.
  history.replaceState(history.state, "", location.pathname);
  return key !== ownerKey() ? key : null;
}

/** Every other library this browser has had, latest first. There are no accounts, so losing a key loses its quizzes. */
export function previousLibraries(): string[] {
  const single = localStorage.getItem("guyhoot:previous-owner"); // How the first version stored it.
  // Also from a damaged list: these keys are the only way back.
  const stored = localStorage.getItem(PREVIOUS)?.match(/[0-9a-f]{48}/g) ?? [];
  return [...new Set([...stored, ...(single ? [single] : [])])].filter((key) => key !== ownerKey());
}

export function openLibrary(key: string) {
  // Another tab may have switched since this one opened; its library must not get lost either.
  const known = [ownerKey(), localStorage.getItem(OWNER), ...previousLibraries()];
  localStorage.setItem(PREVIOUS, JSON.stringify([...new Set(known)].filter((k) => k && k !== key)));
  localStorage.setItem(OWNER, key);
  location.replace("/library");
}

function useOwner(): string | null {
  const [owner, setOwner] = useState<string | null>(null);
  useEffect(() => setOwner(ownerKey()), []);
  return owner;
}

/* ---------- clock ---------- */

let offset = 0;
let syncing = false;

/** Keeps the sample with the fastest round trip: it leaves the least room for error. */
async function syncClock() {
  if (syncing || !client) return;
  syncing = true;
  try {
    await client.mutation(api.games.clock, {}); // Opens the connection, so it is not measured.
    let best = 2000;
    for (let i = 0; i < 3; i++) {
      const sent = Date.now();
      const server = await client.mutation(api.games.clock, {});
      const trip = Date.now() - sent;
      if (trip < best) {
        best = trip;
        offset = server - (sent + trip / 2);
      }
    }
  } catch {
    /* Keep the device's own clock. */
  } finally {
    syncing = false;
  }
}

function useSyncedClock() {
  useEffect(() => {
    const sync = () => {
      if (document.visibilityState === "visible") void syncClock();
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);
}

export const serverNow = () => Date.now() + offset;

/* ---------- quizzes ---------- */

export function useQuizzes(): Quiz[] | undefined {
  const owner = useOwner();
  const quizzes = useQuery(api.quizzes.list, owner ? { owner } : "skip");
  // null: this browser is new here, so give it the sample quizzes.
  useEffect(() => {
    if (!owner || quizzes !== null) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const seed = () =>
      void mutate(api.quizzes.seed, { owner, language: currentLanguage() }).catch(() => {
        if (!stopped) timer = setTimeout(seed, 5000);
      });
    seed();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [owner, quizzes]);
  return quizzes ?? undefined;
}

export function useQuiz(id: string): Quiz | null | undefined {
  const owner = useOwner();
  return useQuery(api.quizzes.get, owner ? { owner, id } : "skip");
}

/** Pictures already uploaded in this tab, so autosave sends each one once. */
const uploads = new Map<string, Promise<string>>();

function upload(dataUrl: string): Promise<string> {
  let pending = uploads.get(dataUrl);
  if (!pending) {
    pending = (async () => {
      const owner = ownerKey();
      const target = await mutate(api.quizzes.uploadUrl, { owner });
      const blob = await (await fetch(dataUrl)).blob();
      const response = await fetch(target, {
        method: "POST",
        headers: { "Content-Type": blob.type },
        body: blob,
      });
      if (!response.ok) throw new Error("The picture or sound could not be uploaded.");
      const { storageId } = await response.json();
      const url = await mutate(api.quizzes.imageUrl, { owner, storageId });
      if (!url) throw new Error("That picture or sound is too large.");
      return url;
    })();
    uploads.set(dataUrl, pending);
    pending.catch(() => uploads.delete(dataUrl));
  }
  return pending;
}

/**
 * `base` is the version the edit started from; a newer one on the server refuses the save.
 * Resolves to the new version.
 */
export async function saveQuiz(quiz: Quiz, base?: number): Promise<number> {
  const stored = async <T extends { image?: string }>(one: T): Promise<T> =>
    one.image?.startsWith("data:") ? { ...one, image: await upload(one.image) } : one;
  const questions = await Promise.all(
    quiz.questions.map(async (q) => ({
      ...(await stored(q)),
      ...(q.clip?.startsWith("data:") && { clip: await upload(q.clip) }),
      options: await Promise.all(q.options.map(stored)),
    })),
  );
  return mutate(api.quizzes.save, { owner: ownerKey(), quiz: { ...quiz, questions }, base });
}

export async function deleteQuiz(id: string): Promise<void> {
  await mutate(api.quizzes.remove, { owner: ownerKey(), id });
}

/* ---------- sharing ---------- */

/** The code in a link that lets anyone copy this quiz. */
export const shareQuiz = (id: string): Promise<string> =>
  mutate(api.quizzes.share, { owner: ownerKey(), id, proposal: newId() });

export async function unshareQuiz(id: string): Promise<void> {
  await mutate(api.quizzes.unshare, { owner: ownerKey(), id });
}

export async function saveScore(share: string, score: Score): Promise<void> {
  await mutate(api.quizzes.addScore, { share, player: thisBrowser(), ...score });
}

export async function removeScore(share: string, { name, right, total }: Score): Promise<void> {
  await mutate(api.quizzes.removeScore, { owner: ownerKey(), share, name, right, total });
}

export async function setCloses(id: string, at: number | null): Promise<void> {
  await mutate(api.quizzes.setCloses, { owner: ownerKey(), id, at });
}

export const useCloses = (share: string): number | null | undefined => useQuery(api.quizzes.closes, { share });

export const useScores = (share: string): Score[] | undefined => useQuery(api.quizzes.scores, { share });

/** Which of my quizzes have a link. */
export function useSharedIds(): string[] {
  const owner = useOwner();
  return useQuery(api.quizzes.sharedIds, owner ? { owner } : "skip") ?? [];
}

export const useSharedQuiz = (share: string): Quiz | null | undefined => useQuery(api.quizzes.shared, { share });

/** Adds a quiz for someone who may never have opened their library. */
export async function adoptQuiz(quiz: Quiz): Promise<void> {
  await mutate(api.quizzes.seed, { owner: ownerKey(), language: currentLanguage() });
  await saveQuiz(quiz);
}

/* ---------- hosting ---------- */

export function useHostGame(pin: string): Game | null | undefined {
  useSyncedClock();
  const owner = useOwner();
  const hosted = useQuery(api.games.hosted, owner ? { owner, pin } : "skip");
  const q = hosted?.quiz.questions[hosted.index];
  const given = useQuery(api.games.given, owner && hosted ? { owner, pin, question: hosted.phase === "finished" ? undefined : (q?.id ?? "") } : "skip");
  // Before a question opens there is nothing to wait for.
  const none = hosted?.phase === "lobby" || hosted?.phase === "ready" || (hosted?.phase === "reveal" && q?.type === "slide");
  const now = useMemo(() => {
    const answers = given ?? (none ? {} : undefined);
    return hosted && answers && { ...hosted, answers };
  }, [hosted, given, none]);
  // While the answers to something else are on their way, what was there stays.
  const [last, setLast] = useState(now);
  if (now && now !== last) setLast(now);
  if (!owner || hosted === undefined) return undefined;
  return hosted && (now ?? (last?.pin === pin ? last : undefined));
}

export function useRecentGames(): GameSummary[] | undefined {
  const owner = useOwner();
  return useQuery(api.games.recent, owner ? { owner } : "skip");
}

export function useEvening(pin: string): Evening | undefined {
  const owner = useOwner();
  return useQuery(api.games.evening, owner ? { owner, pin } : "skip") ?? undefined;
}

/** The PIN of the next game, or null when this one is not over. */
export const playAgain = (pin: string, key?: string): Promise<string | null> =>
  mutate(api.games.again, { owner: key ?? ownerKey(), pin });

export const createGame = (quizId: string): Promise<string> =>
  mutate(api.games.create, { owner: ownerKey(), quizId });

export async function advanceGame(pin: string, from: { phase: string; index: number }, key?: string): Promise<void> {
  await mutate(api.games.advance, { owner: key ?? ownerKey(), pin, from });
}
/** The server schedules its own ticks. */
export async function tickGame(_pin: string): Promise<void> {}
export async function endGame(pin: string, key?: string, next?: string): Promise<void> {
  await mutate(api.games.end, { owner: key ?? ownerKey(), pin, next });
}
export async function setLocked(pin: string, locked: boolean): Promise<void> {
  await mutate(api.games.setLocked, { owner: ownerKey(), pin, locked });
}
export async function shuffleGame(pin: string): Promise<void> {
  await mutate(api.games.shuffle, { owner: ownerKey(), pin });
}
export async function setAuto(pin: string, auto: boolean, key?: string): Promise<void> {
  await mutate(api.games.setAuto, { owner: key ?? ownerKey(), pin, auto });
}
export async function acceptAnswer(pin: string, questionId: string, text: string, undo = false, key?: string): Promise<void> {
  await mutate(api.games.accept, { owner: key ?? ownerKey(), pin, questionId, text, undo });
}
export async function voteOn(pin: string, questionId: string, words: string[], key?: string): Promise<void> {
  await mutate(api.games.voteOn, { owner: key ?? ownerKey(), pin, questionId, words });
}
export async function breakTie(pin: string, prompt: string, key?: string): Promise<void> {
  await mutate(api.games.breakTie, { owner: key ?? ownerKey(), pin, prompt });
}
export async function setCounts(pin: string, questionId: string, counts: boolean, key?: string): Promise<void> {
  await mutate(api.games.setCounts, { owner: key ?? ownerKey(), pin, questionId, counts });
}
export async function extendQuestion(pin: string, index: number, key?: string): Promise<void> {
  await mutate(api.games.extend, { owner: key ?? ownerKey(), pin, index });
}
export async function setApart(pin: string, apart: boolean): Promise<void> {
  await mutate(api.games.setApart, { owner: ownerKey(), pin, apart });
}
export async function setLength(pin: string, length: number): Promise<void> {
  await mutate(api.games.setLength, { owner: ownerKey(), pin, length });
}
export async function setDice(pin: string, dice: boolean): Promise<void> {
  await mutate(api.games.setDice, { owner: ownerKey(), pin, dice });
}
export async function setRoomy(pin: string, roomy: boolean): Promise<void> {
  await mutate(api.games.setRoomy, { owner: ownerKey(), pin, roomy });
}

export async function setCalm(pin: string, calm: boolean): Promise<void> {
  await mutate(api.games.setCalm, { owner: ownerKey(), pin, calm });
}

export async function setTeams(pin: string, teams: number): Promise<void> {
  await mutate(api.games.setTeams, { owner: ownerKey(), pin, teams });
}
export async function pickTeam(pin: string, playerId: string, team: number): Promise<void> {
  await mutate(api.games.pickTeam, { pin, playerId, team });
}
export async function moveSeat(pin: string, from: string): Promise<string> {
  const to = newId();
  await patiently(() => mutate(api.games.moveSeat, { pin, from, to }), (e) => e instanceof ServerTrouble);
  return to;
}
export async function removePlayer(pin: string, playerId: string): Promise<void> {
  await mutate(api.games.leave, { pin, playerId });
}

/* ---------- playing ---------- */

export function usePlayerGame(pin: string, playerId: string | null): PlayerView | null | undefined {
  useSyncedClock();
  const stage = useQuery(api.games.stage, playerId ? { pin } : "skip");
  const seat = useQuery(api.games.seat, playerId && stage ? { game: stage.game, playerId } : "skip");
  return useMemo(() => {
    if (!playerId || stage === null || seat === null) return null;
    if (!stage || !seat) return undefined;
    const { game: _, ...rest } = stage;
    return seen(rest, seat.me, seat.mine?.question === rest.question?.id ? seat.mine ?? undefined : undefined);
  }, [playerId, stage, seat]);
}

/** How many are in each team, while people pick one. */
export const useTeamSizes = (pin: string): number[] | undefined => useQuery(api.games.teamSizes, { pin });

export const useReview = (pin: string, playerId: string): ReviewLine[] | undefined => useQuery(api.games.review, { pin, playerId });

export function useDoor(pin: string): Door | null | undefined {
  return useQuery(api.games.door, { pin });
}

export async function joinGame(
  pin: string,
  input: { name: string; look: Look; bot?: boolean; team?: number },
): Promise<string> {
  const id = newId();
  // Above all when the next game appears on every phone at once. The id makes a retry safe.
  await patiently(() => mutate(api.games.join, { pin, id, ...input }), (e) => e instanceof ServerTrouble);
  return id;
}

export async function answerQuestion(
  pin: string,
  playerId: string,
  input: { questionId: string; choices: string[]; text: string; bigHoot: boolean },
): Promise<void> {
  await mutate(api.games.answer, { pin, playerId, ...input });
}

/* ---------- the host's phone ---------- */

export async function inviteRemote(pin: string): Promise<void> {
  await mutate(api.games.inviteRemote, { owner: ownerKey(), pin, code: newId() });
}

export async function withdrawRemote(pin: string): Promise<void> {
  await mutate(api.games.withdrawRemote, { owner: ownerKey(), pin });
}

export async function dropRemote(pin: string): Promise<void> {
  await mutate(api.games.dropRemote, { owner: ownerKey(), pin });
}

export async function claimRemote(pin: string, code: string): Promise<void> {
  await mutate(api.games.claimRemote, { pin, code, key: remoteKey() });
}

export function useRemoteGame(pin: string): RemoteView | null | undefined {
  useSyncedClock();
  const [key, setKey] = useState<string | null>(null);
  useEffect(() => setKey(remoteKey()), []);
  const view = useQuery(api.games.remote, key ? { pin, key } : "skip");
  const nextPin = useQuery(api.games.remoteNext, key ? { pin, key } : "skip") ?? undefined;
  return view && { ...view, nextPin };
}

/* ---------- reactions ---------- */

export async function sendCheer(pin: string, playerId: string, kind: number): Promise<void> {
  await mutate(api.games.cheer, { pin, playerId, kind });
}

export async function giveOpinion(pin: string, playerId: string, opinion: number): Promise<void> {
  await mutate(api.games.opine, { pin, playerId, opinion });
}

/** How many gave each opinion. Nothing yet while loading. */
export function useOpinions(pin: string): number[] | undefined {
  const owner = useOwner();
  return useQuery(api.games.opinions, owner ? { owner, pin } : "skip") ?? undefined;
}

export function useCheers(pin: string): Cheer[] | undefined {
  const owner = useOwner();
  return useQuery(api.games.cheers, owner ? { owner, pin } : "skip");
}
