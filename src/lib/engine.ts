/**
 * The rules of the game as pure functions: (game, input, now) -> game.
 * No browser or framework imports, so Convex mutations can reuse this file.
 */
import { bubbles } from "./bubbles";
import { hash } from "./hash";
import { isDiceName } from "./names";
import { CLIP_SECONDS } from "./clip";
import { hits, placeText, readPlace } from "./spot";
import type {
  Option,
  Answer,
  Game,
  GameSummary,
  Look,
  Numbering,
  Phase,
  Player,
  PlayerView,
  Question,
  Quiz,
  Evening,
  RemoteView,
  ReviewLine,
  Door, QuestionType, Seat, Stage, TeamStanding, TogetherScore,
} from "./types";

export const READY_MS = 4000;
/** How long autopilot leaves results on screen. */
export const AUTO_REVEAL_MS = 8000;
const AUTO_NOTE_MS = 4000;
const AUTO_SLIDE_MS = 10_000;
/** Time to talk about the words, and to start a vote on them. */
const AUTO_CLOUD_MS = 20_000;
const AUTO_STANDINGS_MS = 6000;
/** Slack for answers that were on their way when the moon went dark. */
export const GRACE_MS = 400;
const MAX_PLAYERS = 100;
export const MAX_NAME = 16;
export const RECENT_GAMES = 8;
export const TEAM_CHOICES = [2, 3, 4];
/** Instead of a number of teams: everyone in one. */
export const TOGETHER = 1;

const BASE_POINTS = 100;
const SPEED_POINTS = 50;
const STREAK_STEP = 10;
const STREAK_CAP = 50;
/** Estimates have no speed bonus: thinking is the point. */
const CLOSEST_POINTS = 150;
const BIG_HOOT_PENALTY = 50;
/** Alone there is nobody to be closer than, so within a tenth counts as right. */
const SOLO_MARGIN = 0.1;
const SOLO_YEARS = 10;
/** Longest entry in a word cloud. */
export const MAX_WORD = 24;
/** What the host can add to a running question. */
const EXTRA_MS = 10_000;

export class GameError extends Error {}

export function createGame(quiz: Quiz, pin: string, now: number): Game {
  const problem = quizProblems(quiz)[0];
  if (problem) throw new GameError(problem.message);
  return {
    pin,
    // Blank spellings left in the editor must not end up as the answer on screen.
    quiz: {
      ...quiz,
      questions: quiz.questions.map((q) => ({ ...q, accepted: q.accepted.filter((a) => a.trim()) })),
    },
    phase: "lobby",
    index: -1,
    phaseStartedAt: now,
    phaseEndsAt: null,
    locked: false,
    players: {},
    answers: {},
    createdAt: now,
  };
}

export const SAME_EVENING_MS = 6 * 60 * 60 * 1000;

/**
 * Games whose players are probably still in the room when their host opens or
 * starts another: those that ended, and lobbies the host turned away from. Skip
 * lobbies without players: those may be rounds prepared in advance.
 */
export function leftBehind<G extends Pick<Game, "phase" | "index" | "phaseStartedAt">>(games: G[], now: number): G[] {
  return games.filter((g) => (g.phase === "lobby" || (g.phase === "finished" && g.index >= 0)) && now - g.phaseStartedAt < SAME_EVENING_MS);
}

type When = Pick<Game, "phase" | "createdAt" | "phaseStartedAt">;
/** Rounds may be made in the afternoon and played at night, so a lobby counts for longer than a game. */
export const isTonight = (game: When, now: number): boolean =>
  game.phase === "lobby" ? now - game.createdAt < 2 * SAME_EVENING_MS : now - game.phaseStartedAt < SAME_EVENING_MS;

/**
 * Where to go when this game ends: the later game its host is running already,
 * otherwise the first lobby that was prepared after it.
 */
export function preparedNext(game: Pick<Game, "createdAt">, others: (When & Pick<Game, "pin">)[], now: number): string | undefined {
  const later = others
    .filter((g) => canJoin(g) && g.createdAt > game.createdAt && isTonight(g, now))
    .sort((a, b) => a.createdAt - b.createdAt);
  return (later.findLast((g) => g.phase !== "lobby") ?? later[0])?.pin;
}

/** What someone finds who types the PIN: before they build an otter, not after. */
export function door(game: Pick<Game, "phase" | "locked" | "dice" | "nextPin">, next: Pick<Game, "phase"> | null | undefined): Door {
  return {
    closed: game.phase === "finished" ? "over" : game.locked ? "locked" : undefined,
    dice: game.dice,
    nextPin: canJoin(next) ? game.nextPin : undefined,
  };
}

/** Whether pointing a phone to this game still makes sense. */
export const canJoin = (game: Pick<Game, "phase"> | null | undefined): boolean => !!game && game.phase !== "finished";

export function currentQuestion(game: Game): Question | null {
  return game.quiz.questions[game.index] ?? null;
}

/** Polls and word clouds have no right answer. */
/** A poll with only numbers to choose from, such as 1 to 5. */
const isScale = (q: Pick<Question, "type" | "options">): boolean =>
  q.type === "poll" && q.options.length > 0 && q.options.every((o) => !o.image && /^-?\d+([.,]\d+)?$/.test(o.text.trim()));

/**
 * The option a number key stands for: the one that says that number, else the
 * one in that place. Among nothing but numbers a place would only mislead.
 */
export function optionForKey<O extends Pick<Option, "text">>(options: O[], digit: number): O | undefined {
  const says = options.find((o) => o.text.trim() === String(digit));
  return says ?? (options.some((o) => /^\d+$/.test(o.text.trim())) ? undefined : options[digit - 1]);
}

/** What people chose on a scale. Null when nobody did, or when it is no scale. */
export function average(q: Question, answers: Pick<Answer, "choices">[]): number | null {
  if (!isScale(q)) return null;
  const chosen = answers.flatMap((a) => q.options.filter((o) => a.choices.includes(o.id)).map((o) => Number(o.text.trim().replace(",", "."))));
  return chosen.length ? chosen.reduce((sum, n) => sum + n, 0) / chosen.length : null;
}

const UNSCORED = new Set<QuestionType>(["poll", "cloud", "slide"]);
export const isScored = (q: Pick<Question, "type" | "off">): boolean => !q.off && !UNSCORED.has(q.type);

/** Answers that are typed instead of tapped. */
export const isTyped = (q: Pick<Question, "type">): boolean => q.type === "text" || q.type === "estimate" || q.type === "cloud" || q.type === "pin";

/** Options as every screen of this game shows them. Things to put in order come mixed, never in the right order. */
export function shownOptions(q: Question, pin: string): Question["options"] {
  if (q.type !== "order") return q.options;
  const mixedUp = q.options
    .map((option) => ({ option, at: hash(`${pin}:${q.id}:${option.id}`) }))
    .sort((a, b) => a.at - b.at)
    .map((x) => x.option);
  return mixedUp.every((o, i) => o === q.options[i]) ? [...mixedUp.slice(1), ...mixedUp.slice(0, 1)] : mixedUp;
}

/** What to call an option in a list of results. A picture without a text goes by its place in the question. */
export const optionName = (q: Pick<Question, "options">, option: Option): string =>
  option.text.trim() || (option.image ? `🖼️ ${q.options.indexOf(option) + 1}` : "");

export function isMultiple(q: Question): boolean {
  return q.type === "choice" && q.correct.length > 1;
}

/** Slides ask nothing, so they do not count. */
export const asking = (questions: Question[]): number => questions.filter((q) => q.type !== "slide").length;

export function numbering(questions: Question[], index: number): Numbering | null {
  const q = questions[index];
  return !q || q.type === "slide" ? null : { n: asking(questions.slice(0, index + 1)), total: asking(questions) };
}

/* ---------- players ---------- */

/** One character as people see it: with its accents, or a whole flag or family. */
const SEEN = /\p{RI}\p{RI}|\P{M}(?:[\p{M}\p{EMod}\u{E0020}-\u{E007F}]|\u200d.)*|./gsu;

/** At most `MAX_NAME`, without cutting an emoji in half. */
export function shortName(name: string): string {
  if (name.length <= MAX_NAME) return name;
  let short = "";
  for (const [sign] of name.matchAll(SEEN)) {
    if (short.length + sign.length > MAX_NAME) break;
    short += sign;
  }
  return short;
}

/** What others see of a name. Some characters show nothing at all. */
export const readable = (name: string) => name.normalize("NFC").replace(/\p{Default_Ignorable_Code_Point}|\u2800/gu, "").trim().toLowerCase();

export function join(
  game: Game,
  input: { id: string; name: string; look: Look; bot?: boolean; team?: number },
  now: number,
): Game {
  const name = shortName(input.name.replace(/\s+/g, " ").trim());
  const visible = readable(name);
  if (!visible) throw new GameError("Pick a name first.");
  if (game.phase === "finished") throw new GameError("This game is over.");
  if (game.locked) throw new GameError("The host has closed the door.");
  if (game.dice && !isDiceName(name)) throw new GameError("In this game the dice picks your name.");
  if (Object.keys(game.players).length >= MAX_PLAYERS)
    throw new GameError("The water is full.");
  const taken = Object.values(game.players).some(
    (p) => readable(p.name) === visible,
  );
  if (taken) throw new GameError("Someone already has that name.");
  const player: Player = {
    id: input.id,
    name,
    look: input.look,
    bot: input.bot ?? false,
    score: 0,
    streak: 0,
    bestStreak: 0,
    correctCount: 0,
    correctMs: 0,
    bigHootOn: null,
    previousRank: null,
    joinedAt: now,
    // From a game before this one everyone goes back to their own team.
    ...(game.teams && { team: Array.from({ length: game.teams }, (_, i) => i).find((i) => i === input.team) ?? smallestTeam(game.teams, Object.values(game.players)) }),
  };
  return { ...game, players: { ...game.players, [input.id]: player } };
}

/** What stays of `closestAt` without the answers of someone who left. */
export function closestWithout(game: Pick<Game, "quiz" | "closestAt">, given: (question: string) => Pick<Answer, "correct"> | undefined): number[] | undefined {
  return game.closestAt?.map((n, i) => (n > 0 && given(game.quiz.questions[i]!.id)?.correct ? n - 1 : n));
}

export function removePlayer(game: Game, playerId: string, now: number): Game {
  if (!game.players[playerId] || game.phase === "finished") return game;
  const players = { ...game.players };
  delete players[playerId];
  const answers = Object.fromEntries(
    Object.entries(game.answers).map(([qid, byPlayer]) => {
      const rest = { ...byPlayer };
      delete rest[playerId];
      return [qid, rest];
    }),
  );
  return closeIfEveryoneAnswered({ ...game, players, answers, closestAt: closestWithout(game, (q) => game.answers[q]?.[playerId]) }, now);
}

/** The same player under a new secret, so the phone that knew the old one is out. */
export function moveSeat(game: Game, from: string, to: string): Game {
  const { [from]: player, ...others } = game.players;
  if (!player) throw new GameError("This code was already used. Ask the host for a new one.");
  const answers = Object.fromEntries(Object.entries(game.answers).map(([question, { [from]: mine, ...rest }]) => [question, mine ? { ...rest, [to]: mine } : rest]));
  return { ...game, players: { ...others, [to]: { ...player, id: to } }, answers };
}

/* ---------- order ---------- */

export function mixed<T>(list: T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/**
 * Mixes the questions and their options for this game only. Opening polls stay
 * first, as they are there to warm up, and true stays above false. Once more puts it back.
 */
export function shuffle(game: Game, random: () => number): Game {
  if (game.phase !== "lobby") throw new GameError("The order is fixed once the game has started.");
  const { questions } = game.quiz;
  if (game.unshuffled) {
    const back = <T extends { id: string }>(list: T[], ids: string[]) => list.toSorted((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
    const { unshuffled } = game;
    const ordered = back(questions, unshuffled.map((q) => q.id)).map((q, i) => ({ ...q, options: back(q.options, unshuffled[i]!.options) }));
    return { ...game, shuffled: undefined, unshuffled: undefined, quiz: { ...game.quiz, questions: ordered } };
  }
  const firstScored = questions.findIndex(isScored);
  const opening = firstScored < 0 ? questions.length : firstScored;
  // A slide keeps its place, so the end of the second round stays the end of the second round.
  const rest = mixed(questions.slice(opening).filter((q) => q.type !== "slide"), random);
  return {
    ...game,
    shuffled: true,
    unshuffled: questions.map((q) => ({ id: q.id, options: q.options.map((o) => o.id) })),
    quiz: {
      ...game.quiz,
      questions: [...questions.slice(0, opening), ...questions.slice(opening).map((q) => (q.type === "slide" ? q : rest.pop()!))].map((q) =>
        q.type === "boolean" || q.type === "order" || isScale(q) ? q : { ...q, options: mixed(q.options, random) },
      ),
    },
  };
}

/** How many questions a host can choose to play. */
export const LENGTHS = [5, 10, 15, 20, 30, 50];

/** Another game by the same rules as the one before. */
export function likeBefore(lobby: Game, before: Game, random: () => number): Game {
  const { teams, length, calm, roomy, dice, apart, auto } = before;
  const game = { ...lobby, teams, together: before.together, length, calm, roomy, dice, apart, auto };
  return before.shuffled ? shuffle(game, random) : game;
}

/** Which questions of a quiz were asked in the other games of this evening, each as often as it was. */
export const playedBefore = (quizId: string, games: (When & Pick<Game, "quiz" | "index">)[], now: number): string[] =>
  games.filter((g) => g.quiz.id === quizId && g.phase !== "lobby" && isTonight(g, now)).flatMap((g) => g.quiz.questions.slice(0, g.index + 1).map((q) => q.id));

/** Of a long quiz only some questions. 0 is all of them. */
export function setLength(game: Game, length: number): Game {
  if (game.phase !== "lobby") throw new GameError("The rules are fixed once the game has started.");
  if (length !== 0 && !LENGTHS.includes(length)) throw new GameError("Pick one of the lengths.");
  return { ...game, length: length || undefined };
}

/**
 * Leaves the number of questions the host asked for, in the order they had. The
 * PIN decides which, after those that were not asked yet this evening. A slide stays when something
 * of what it introduces does, and so do those that end the quiz.
 */
function shorten(game: Game, before: string[]): Game {
  const { questions } = game.quiz;
  const asked = questions.filter((q) => q.type !== "slide");
  if (!game.length || asked.length <= game.length) return game;
  const chance = (q: Question) => hash(`${game.pin}:${q.id}`);
  const times = (q: Question) => before.filter((id) => id === q.id).length;
  const picked = new Set(asked.toSorted((a, b) => times(a) - times(b) || chance(a) - chance(b)).slice(0, game.length));
  const stays = (q: Question, i: number) => {
    if (q.type !== "slide") return picked.has(q);
    // Slides right after each other introduce the same.
    const rest = questions.slice(i + 1);
    const part = rest.slice(rest.findIndex((other) => other.type !== "slide"));
    const next = part.findIndex((other) => other.type === "slide");
    return rest.every((other) => other.type === "slide") || part.slice(0, next < 0 ? undefined : next).some((other) => picked.has(other));
  };
  return { ...game, quiz: { ...game.quiz, questions: questions.filter(stays) } };
}

/* ---------- teams ---------- */

export const teamSizes = (teams: number, players: Pick<Player, "team">[]): number[] =>
  Array.from({ length: teams }, (_, t) => players.filter((p) => p.team === t).length);

function smallestTeam(teams: number, players: Player[]): number {
  const sizes = teamSizes(teams, players);
  return sizes.indexOf(Math.min(...sizes));
}

/** Deals everyone over the teams in the order they came in. 0 goes back to playing alone, 1 is everyone together. */
export function setTeams(game: Game, teams: number): Game {
  if (game.phase !== "lobby") throw new GameError("Teams are fixed once the game has started.");
  if (teams !== 0 && teams !== TOGETHER && !TEAM_CHOICES.includes(teams)) throw new GameError("Pick 2, 3 or 4 teams.");
  const seated = Object.values(game.players).sort((a, b) => a.joinedAt - b.joinedAt);
  return {
    ...game,
    teams: teams > 1 ? teams : undefined,
    together: teams === TOGETHER || undefined,
    players: Object.fromEntries(
      seated.map((p, i) => [p.id, { ...p, team: teams > 1 ? i % teams : undefined }]),
    ),
  };
}

/** The share of right answers that earns each star. */
export const STARS = [0.5, 0.7, 0.85];

/**
 * What the room got right, out of all the chances it had. Of an estimate only
 * the closest third is ever right, so no more than that counts as a chance,
 * unless more people were equally close.
 */
export function together(game: Pick<Game, "quiz" | "closedAt" | "closestAt" | "players">): TogetherScore {
  const players = Object.values(game.players);
  const asked = (game.closedAt ?? []).reduce((sum, closed, i) => {
    const q = game.quiz.questions[i]!;
    const present = players.filter((p) => p.joinedAt <= closed).length;
    return sum + (!isScored(q) ? 0 : q.type === "estimate" ? Math.min(present, Math.max(Math.ceil(present / 3), game.closestAt?.[i] ?? 0)) : present);
  }, 0);
  // More only in a game from before it was kept how many were equally close.
  const right = Math.min(asked, players.reduce((sum, p) => sum + p.correctCount, 0));
  return { right, asked, stars: asked ? STARS.filter((from) => right / asked >= from).length : 0 };
}

/** Only before the start, so everyone plays every question by the same rules. */
export function setCalm(game: Game, calm: boolean): Game {
  if (game.phase !== "lobby") throw new GameError("The rules are fixed once the game has started.");
  return { ...game, calm: calm || undefined };
}

/** Who joins from now on throws the dice for a name. */
export function setDice(game: Game, dice: boolean): Game {
  if (game.phase !== "lobby") throw new GameError("The rules are fixed once the game has started.");
  return { ...game, dice: dice || undefined };
}

/** Twice the time, for a room with children or grandparents. */
export function setRoomy(game: Game, roomy: boolean): Game {
  if (game.phase !== "lobby") throw new GameError("The rules are fixed once the game has started.");
  return { ...game, roomy: roomy || undefined };
}

/** How long a question stays open in this game. */
export const secondsFor = (game: Pick<Game, "roomy">, q: Question): number => q.seconds * (game.roomy ? 2 : 1);

/** For people who do not see the big screen: phones get its pictures and sounds as well. */
export function setApart(game: Game, apart: boolean): Game {
  if (game.phase !== "lobby") throw new GameError("The rules are fixed once the game has started.");
  return { ...game, apart: apart || undefined };
}

export function pickTeam(game: Game, playerId: string, team: number): Game {
  const player = game.players[playerId];
  if (!player) throw new GameError("You are not in this game.");
  if (game.phase !== "lobby") throw new GameError("Teams are fixed once the game has started.");
  if (!game.teams || !Number.isInteger(team) || team < 0 || team >= game.teams)
    throw new GameError("That team is not playing.");
  if (player.team === team) return game;
  return { ...game, players: { ...game.players, [playerId]: { ...player, team } } };
}

/** With teams the crown is for the whole team. */
export const wearsCrown = (rank: number, team: number | undefined, teams: TeamStanding[]): boolean =>
  teams.length > 0 ? teams.some((t) => t.team === team && t.rank === 1 && t.score > 0) : rank === 1;

/** A team scores the average of its members, so uneven teams still have an even chance. */
export function teamRanking(game: Game): TeamStanding[] {
  if (!game.teams) return [];
  const teams = Array.from({ length: game.teams }, (_, team) => {
    const members = Object.values(game.players).filter((p) => p.team === team);
    const sum = members.reduce((total, p) => total + p.score, 0);
    return { team, players: members.length, score: members.length ? Math.round(sum / members.length) : 0 };
  })
    .filter((t) => t.players > 0)
    .sort((a, b) => b.score - a.score || a.team - b.team);
  return teams.map((t) => ({ ...t, rank: 1 + teams.filter((other) => other.score > t.score).length }));
}

/* ---------- phases ---------- */

/** How long it takes to read a text out loud. */
const aloud = (text: string) => text.length * 70;

/** When a break is over, on a slide that has one. */
export const breakEnds = (q: Pick<Question, "type" | "minutes"> | null, startedAt: number): number | null =>
  q?.type === "slide" && q.minutes ? startedAt + q.minutes * 60_000 : null;

/** Time to read the question. Before a sound a long one gets more, or the voice that reads it is cut off by the clip. */
export const readyFor = (q: Pick<Question, "clip" | "prompt">): number => (q.clip ? Math.min(12_000, Math.max(READY_MS, 1000 + aloud(q.prompt))) : READY_MS);

/** How long a room looks at a slide, or at an answer. */
function lookingAt(q: Question): number {
  if (q.type === "slide") return q.minutes ? q.minutes * 60_000 : Math.max(AUTO_SLIDE_MS, q.clip ? (CLIP_SECONDS + 2) * 1000 : 0, aloud(`${q.prompt} ${q.note ?? ""}`));
  return (q.type === "cloud" ? AUTO_CLOUD_MS : AUTO_REVEAL_MS) + (q.note ? Math.max(AUTO_NOTE_MS, aloud(q.note)) : 0);
}

/** A question closes when everyone has answered, which is mostly before its time is up. */
const USUALLY = 2 / 3;

/** About how many minutes a game of these questions takes. From ten on in steps of five: it is a guess. */
export function minutesFor(questions: Question[], { roomy, length }: Pick<Game, "roomy" | "length"> = {}): number {
  const sum = (some: Question[], time: (q: Question) => number) => some.reduce((total, q) => total + time(q), 0);
  const asked = questions.filter((q) => q.type !== "slide");
  const each = sum(asked, (q) => readyFor(q) + secondsFor({ roomy }, q) * 1000 * USUALLY + lookingAt(q) + AUTO_STANDINGS_MS);
  const part = length ? Math.min(1, length / Math.max(1, asked.length)) : 1;
  const minutes = (each * part + sum(questions.filter((q) => q.type === "slide"), lookingAt)) / 60_000;
  return minutes < 10 ? Math.max(1, Math.round(minutes)) : Math.round(minutes / 5) * 5;
}

/** Only autopilot puts a clock on the screens between questions. */
function pause(game: Game, phase: Phase): number | undefined {
  if (!game.auto) return undefined;
  const q = currentQuestion(game);
  if (phase === "reveal" && q) return lookingAt(q);
  return phase === "standings" ? AUTO_STANDINGS_MS : undefined;
}

export function setAuto(game: Game, auto: boolean, now: number): Game {
  const next = { ...game, auto: auto || undefined };
  if (game.phase !== "reveal" && game.phase !== "standings") return next;
  const duration = pause(next, game.phase);
  // A break keeps the end that everyone sees.
  const since = breakEnds(currentQuestion(game), 0) === null ? now : game.phaseStartedAt;
  return { ...next, phaseEndsAt: duration === undefined ? null : Math.max(now + 1000, since + duration) };
}

function enter(game: Game, phase: Phase, now: number, duration = pause(game, phase)): Game {
  return {
    ...game,
    phase,
    phaseStartedAt: now,
    phaseEndsAt: duration === undefined ? null : now + duration,
  };
}

/** On to this question. A slide has no answers to wait for, so it starts where a question ends. */
function show(game: Game, index: number, now: number): Game {
  const next = { ...game, index };
  return currentQuestion(next)?.type === "slide"
    ? enter({ ...next, ...closing(next, now) }, "reveal", now)
    : enter(next, "ready", now, readyFor(next.quiz.questions[index]!));
}

/** A game that was already under way before this was recorded stays without. */
function closing(game: Game, now: number, closest = 0): Pick<Game, "closedAt" | "closestAt"> {
  const add = (list: number[] = [], value: number) => (list.length === game.index ? [...list, value] : list);
  return { closedAt: add(game.closedAt, now), closestAt: add(game.closestAt, closest) };
}

/** The host pressed the big button. `before` is what they asked earlier this evening, see `playedBefore`. */
export function advance(game: Game, now: number, before: string[] = []): Game {
  switch (game.phase) {
    case "lobby":
      if (Object.keys(game.players).length === 0)
        throw new GameError("Wait for at least one player.");
      // Started after all, so the players stay here.
      return show({ ...shorten(game, before), nextPin: undefined }, 0, now);
    case "ready":
      return openQuestion(game, now);
    case "question":
      return closeQuestion(game, now);
    case "reveal":
      if (game.index >= game.quiz.questions.length - 1) return enter(game, "finished", now);
      // Without points nobody has moved.
      return UNSCORED.has(currentQuestion(game)!.type) ? show(game, game.index + 1, now) : enter(game, "standings", now);
    case "standings":
      return show(game, game.index + 1, now);
    case "finished":
      return game;
  }
}

/** What a phone still sends when the time runs out: something typed, or several taps without Send. */
const isCollected = (q: Question) => isTyped(q) || isMultiple(q) || q.type === "order";
/** Long enough for every phone to hear that it is over and send what it has. */
const LAST_CALL = 1000;

/** The host moves on. Closing a question early first gives phones the moment they have at the end of the clock. */
export function moveOn(game: Game, now: number, before: string[] = []): Game {
  const q = currentQuestion(game);
  if (game.phase !== "question" || !q || !isCollected(q) || game.phaseEndsAt === null || now >= game.phaseEndsAt + GRACE_MS) return advance(game, now, before);
  // The clock closes it, also after a second click.
  return game.phaseEndsAt <= now + LAST_CALL ? game : { ...game, phaseEndsAt: now + LAST_CALL };
}

/** Timed transitions. Safe to call at any moment, any number of times. */
export function tick(game: Game, now: number): Game {
  if (game.phaseEndsAt === null) return game;
  if (game.phase === "ready" && now >= game.phaseEndsAt)
    return openQuestion(game, now);
  if (game.phase === "question" && now >= game.phaseEndsAt + GRACE_MS)
    return closeQuestion(game, now);
  if ((game.phase === "reveal" || game.phase === "standings") && now >= game.phaseEndsAt)
    return advance(game, now);
  return game;
}

function openQuestion(game: Game, now: number): Game {
  const q = currentQuestion(game);
  if (!q) return game;
  return enter(game, "question", now, secondsFor(game, q) * 1000);
}

/** The host gives everyone a little longer for this question, unless it just closed. A break gets a minute. */
export function extend(game: Game, index: number, now: number): Game {
  const over = game.index === index && game.phase === "reveal" ? breakEnds(currentQuestion(game), game.phaseStartedAt) : null;
  if (over !== null) {
    const ends = Math.max(now, over) + 60_000;
    const questions = game.quiz.questions.with(index, { ...game.quiz.questions[index]!, minutes: (ends - game.phaseStartedAt) / 60_000 });
    return { ...game, phaseEndsAt: game.phaseEndsAt && ends, quiz: { ...game.quiz, questions } };
  }
  if (game.phase !== "question" || game.index !== index || game.phaseEndsAt === null) return game;
  return { ...game, phaseEndsAt: Math.max(now, game.phaseEndsAt) + EXTRA_MS };
}

/** A game for one person without a host: straight to the first question, no clock. */
export function practise(quiz: Quiz, pin: string, now: number): Game {
  const seated = join(createGame(quiz, pin, now), { id: "me", name: "You", look: { body: 0, eyes: 0, hat: 0 } }, now);
  return ask({ ...seated, solo: true, apart: true }, 0, now);
}

/** From a result to the next question, or to the end. */
export function practiseNext(game: Game, now: number): Game {
  if (game.index >= game.quiz.questions.length - 1) return endGame(game, now);
  return ask(game, game.index + 1, now);
}

function ask(game: Game, index: number, now: number): Game {
  const next = show(game, index, now);
  return next.phase === "reveal" ? next : { ...openQuestion(next, now), phaseEndsAt: null };
}

export function endGame(game: Game, now: number): Game {
  if (game.phase === "finished") return game;
  const settled = game.phase === "question" ? closeQuestion(game, now) : game;
  return enter(settled, "finished", now);
}

/* ---------- answering ---------- */

/** Records an answer without closing the question. */
export function submitAnswer(
  game: Game,
  playerId: string,
  input: { questionId: string; choices: string[]; text: string; bigHoot: boolean },
  now: number,
): Game {
  const q = currentQuestion(game);
  const player = game.players[playerId];
  if (!player) throw new GameError("You are not in this game.");
  if (!q || game.phase !== "question" || q.id !== input.questionId)
    throw new GameError("This question is closed.");
  if (q.among && !q.among.includes(player.name)) throw new GameError("This one is not for you.");
  if (game.phaseEndsAt !== null && now > game.phaseEndsAt + GRACE_MS)
    throw new GameError("Too late!");
  if (game.answers[q.id]?.[playerId]) return game;

  const known = new Set(q.options.map((o) => o.id));
  let choices = [...new Set(input.choices)].filter((c) => known.has(c));
  if (!isMultiple(q) && q.type !== "order") choices = choices.slice(0, 1);
  const at = q.type === "pin" ? readPlace(input.text) : null;
  if (q.type === "pin" && !at) throw new GameError("Tap the picture first.");
  const text = at ? placeText(at) : input.text.trim().slice(0, q.type === "cloud" ? MAX_WORD : 80);
  if (q.type === "estimate" && (!text || !Number.isFinite(Number(text))))
    throw new GameError("Type a number first.");
  if (q.type === "order" && choices.length < q.options.length)
    throw new GameError("Put all of them in order first.");
  if (isTyped(q) ? !text : choices.length === 0)
    throw new GameError("Pick an answer first.");

  const bigHoot = input.bigHoot && player.bigHootOn === null && isScored(q) && !q.among;
  const entry: Answer = {
    choices,
    text,
    bigHoot,
    ms: Math.max(0, Math.min(now, game.phaseEndsAt ?? now) - game.phaseStartedAt),
    correct: null,
    points: null,
  };
  return {
    ...game,
    players: bigHoot
      ? { ...game.players, [playerId]: { ...player, bigHootOn: q.id } }
      : game.players,
    answers: {
      ...game.answers,
      [q.id]: { ...game.answers[q.id], [playerId]: entry },
    },
  };
}

export function answer(...args: Parameters<typeof submitAnswer>): Game {
  const next = submitAnswer(...args);
  return next === args[0] ? next : closeIfEveryoneAnswered(next, args[3]);
}

export function closeIfEveryoneAnswered(game: Game, now: number): Game {
  const q = currentQuestion(game);
  if (!q || game.phase !== "question") return game;
  const ids = askedNow(game).map((p) => p.id);
  if (ids.length === 0) return game;
  const given = game.answers[q.id] ?? {};
  return ids.every((id) => given[id]) ? closeQuestion(game, now) : game;
}

/** Case, accents, punctuation and spacing never decide whether you are right. */
export function normalise(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Whether an answer is right on its own. Estimates depend on the others, see `judge`. */
function isCorrect(
  q: Question,
  given: Pick<Answer, "choices" | "text">,
): boolean | null {
  if (!isScored(q)) return null;
  if (q.type === "order") return q.options.every((o, i) => given.choices[i] === o.id);
  if (q.type === "pin") {
    const at = readPlace(given.text);
    return !!at && !!q.spot && hits(q.spot, at);
  }
  if (q.type === "text") {
    const mine = normalise(given.text);
    return q.accepted.some((a) =>
      // Answers made only of symbols ("+") normalise to nothing.
      normalise(a) ? normalise(a) === mine : a.trim() === given.text.trim(),
    );
  }
  return (
    given.choices.length === q.correct.length &&
    given.choices.every((c) => q.correct.includes(c))
  );
}

/** How much of an answer in pieces is right, from 0 to 1. Wrong picks take away as much as there are wrong ones to pick, so picking all pays nothing. */
function share(q: Question, { choices }: Pick<Answer, "choices">): number {
  if (q.type === "order") return q.options.filter((o, i) => choices[i] === o.id).length / q.options.length;
  if (!isMultiple(q)) return 0;
  const right = choices.filter((c) => q.correct.includes(c)).length;
  const wrong = (choices.length - right) / Math.max(1, q.options.length - q.correct.length);
  return Math.max(0, right / q.correct.length - wrong);
}

function pointsFor(
  q: Question,
  a: Pick<Answer, "bigHoot" | "choices">,
  correct: boolean | null,
  streak: number,
  base: number,
): number {
  if (correct === null) return 0;
  // A part earns no speed, no streak and no splash: those are for getting it right.
  if (!correct) return a.bigHoot ? -BIG_HOOT_PENALTY : Math.round(BASE_POINTS * share(q, a)) * (q.double ? 2 : 1);
  const bonus = Math.min(STREAK_CAP, Math.max(0, streak - 1) * STREAK_STEP);
  return (base + bonus) * (q.double ? 2 : 1) * (a.bigHoot ? 2 : 1);
}

function speedBonus(seconds: number, ms: number): number {
  return Math.round(SPEED_POINTS * (1 - Math.min(1, ms / (seconds * 1000))));
}

const basePoints = (game: Game, q: Question, a: Answer) => BASE_POINTS + (game.calm ? 0 : speedBonus(secondsFor(game, q), a.ms));

/** How far a guess is from the truth. Without what a computer adds: 1.8 and 1.6 are equally far from 1.7. */
export function distance(guess: number, target: number): number {
  const size = Math.log10(Math.max(Math.abs(guess), Math.abs(target)));
  return Number(Math.abs(guess - target).toFixed(Math.min(100, Math.max(0, 12 - Math.ceil(size)))));
}

type Verdict = { correct: boolean | null; base?: number };

/**
 * Judges all answers to a question together. For an estimate the closest third
 * is right, and the very closest earns the most. Equal distances share a fate.
 */
function judge(q: Question, given: Record<string, Answer>, solo = false): Record<string, Verdict> {
  const entries = Object.entries(given);
  if (q.type !== "estimate")
    return Object.fromEntries(entries.map(([id, a]) => [id, { correct: isCorrect(q, a) }]));
  const off = (a: Answer) => distance(Number(a.text), q.target ?? 0);
  if (solo) {
    const target = q.target ?? 0;
    // Without a unit this is most likely a year, and a tenth of a year is two centuries.
    const year = !q.unit && Number.isInteger(target) && target >= 1000 && target <= 2100;
    // The hair extra makes up for rounding: 0.09 is a tenth away from 0.1.
    const near = year ? SOLO_YEARS : Math.abs(target) * SOLO_MARGIN;
    return Object.fromEntries(entries.map(([id, a]) => [id, { correct: off(a) <= near * (1 + 1e-9), base: BASE_POINTS }]));
  }
  const sorted = entries.map(([, a]) => off(a)).sort((a, b) => a - b);
  const limit = sorted[Math.ceil(sorted.length / 3) - 1] ?? 0;
  return Object.fromEntries(
    entries.map(([id, a]) => [
      id,
      {
        correct: off(a) <= limit,
        base: off(a) === sorted[0] ? CLOSEST_POINTS : BASE_POINTS,
      },
    ]),
  );
}

function closeQuestion(game: Game, now: number): Game {
  const q = currentQuestion(game);
  if (!q) return game;
  if (q.among) return closeTie(game, q, now);
  const ranks = new Map(ranking(game).map((r) => [r.player.id, r.rank]));
  const given = game.answers[q.id] ?? {};
  const verdicts = judge(q, given, game.solo);
  const scored: Record<string, Answer> = {};
  const players: Record<string, Player> = {};

  for (const player of Object.values(game.players)) {
    const a = given[player.id];
    const next = { ...player, previousRank: ranks.get(player.id) ?? null };
    if (isScored(q)) {
      const correct = verdicts[player.id]?.correct ?? false;
      next.streakBefore = player.streak;
      next.bestBefore = player.bestStreak;
      next.streak = correct ? player.streak + 1 : 0;
      next.bestStreak = Math.max(player.bestStreak, next.streak);
      if (a && correct) {
        next.correctCount += 1;
        next.correctMs += a.ms;
      }
    }
    if (a) {
      const { correct, base = basePoints(game, q, a) } = verdicts[player.id]!;
      const wanted = pointsFor(q, a, correct, next.streak, base);
      next.score = Math.max(0, player.score + wanted);
      scored[player.id] = { ...a, correct, points: next.score - player.score };
    }
    players[player.id] = next;
  }
  return enter(
    { ...game, players, ...closing(game, now, q.type === "estimate" ? Object.values(scored).filter((a) => a.correct).length : 0), answers: { ...game.answers, [q.id]: scored } },
    "reveal",
    now,
  );
}

/**
 * The host counts a typed answer as right after all, for everyone who gave it.
 * They end up where they would have been if it had been in the quiz from the start.
 */
export function accept(game: Game, questionId: string, text: string): Game {
  const old = currentQuestion(game);
  if (game.phase !== "reveal" || old?.id !== questionId || old.type !== "text" || old.off) return game;
  const q = { ...old, accepted: [...old.accepted, text] };
  const given = { ...game.answers[q.id] };
  const players = { ...game.players };
  for (const [id, a] of Object.entries(given)) {
    const player = players[id];
    if (!player || a.correct || !isCorrect(q, a)) continue;
    const streak = (player.streakBefore ?? 0) + 1;
    const points = pointsFor(q, a, true, streak, basePoints(game, q, a));
    given[id] = { ...a, correct: true, points, before: { points: a.points ?? 0, bestStreak: player.bestStreak } };
    players[id] = {
      ...player,
      streak,
      bestStreak: Math.max(player.bestStreak, streak),
      correctCount: player.correctCount + 1,
      correctMs: player.correctMs + a.ms,
      score: player.score - (a.points ?? 0) + points,
    };
  }
  // Only what someone really answered.
  if (Object.keys(given).every((id) => given[id] === game.answers[q.id]![id])) return game;
  return {
    ...game,
    players,
    answers: { ...game.answers, [q.id]: given },
    quiz: { ...game.quiz, questions: game.quiz.questions.map((other) => (other === old ? q : other)) },
  };
}

const spelling = (text: string) => normalise(text) || text.trim();

/** Takes `accept` back, as long as the question is on the screen. */
export function unaccept(game: Game, questionId: string, text: string): Game {
  const old = currentQuestion(game);
  if (game.phase !== "reveal" || old?.id !== questionId || old.off) return game;
  const given = { ...game.answers[old.id] };
  const players = { ...game.players };
  const undone = Object.entries(given).filter(([, a]) => a.before && spelling(a.text) === spelling(text));
  if (undone.length === 0) return game;
  for (const [id, a] of undone) {
    const { points, bestStreak } = a.before!;
    given[id] = { ...a, correct: false, points, before: undefined };
    const player = players[id];
    if (!player) continue;
    players[id] = {
      ...player,
      streak: 0,
      bestStreak,
      correctCount: player.correctCount - 1,
      correctMs: player.correctMs - a.ms,
      score: player.score - a.points! + points,
    };
  }
  const q = { ...old, accepted: old.accepted.filter((a) => spelling(a) !== spelling(text)) };
  return {
    ...game,
    players,
    answers: { ...game.answers, [q.id]: given },
    quiz: { ...game.quiz, questions: game.quiz.questions.map((other) => (other === old ? q : other)) },
  };
}

/**
 * Takes the question on the screen out of the game, or back in. Out, everyone is
 * where they were before it, and gets a Big Splash back that was used on it.
 */
export function setCounts(game: Game, questionId: string, counts: boolean): Game {
  const old = currentQuestion(game);
  if (game.phase !== "reveal" || old?.id !== questionId || old.among || !isScored({ type: old.type }) || !old.off === counts) return game;
  const given = game.answers[old.id] ?? {};
  const sign = counts ? 1 : -1;
  const players = Object.fromEntries(Object.entries(game.players).map(([id, player]) => {
    // Absent for who came in after it.
    if (player.streakBefore === undefined) return [id, player];
    const a = given[id];
    const right = a?.correct === true;
    const streak = !counts ? player.streakBefore : right ? player.streakBefore + 1 : 0;
    const next: Player = {
      ...player,
      score: player.score + sign * (a?.points ?? 0),
      correctCount: player.correctCount + (right ? sign : 0),
      correctMs: player.correctMs + (right ? sign * a!.ms : 0),
      streak,
      bestStreak: Math.max(player.bestBefore ?? player.bestStreak, streak),
      bigHootOn: a?.bigHoot ? (counts ? old.id : null) : player.bigHootOn,
    };
    return [id, next];
  }));
  const q = { ...old, off: counts ? undefined : true };
  return { ...game, players, quiz: { ...game.quiz, questions: game.quiz.questions.map((other) => (other === old ? q : other)) } };
}

/** As many as a phone has tokens for. */
export const MAX_VOTE = 6;

/** Of a brainstorm: the words of the room become a poll, and that is the next question. */
export function voteOn(game: Game, questionId: string, words: string[], now: number): Game {
  const q = currentQuestion(game);
  if (game.phase !== "reveal" || q?.id !== questionId || q.type !== "cloud") return game;
  // Only what somebody sent, without what the host has hidden.
  const chosen = grouped(Object.values(game.answers[q.id] ?? {})).filter((w) => words.includes(w.key)).slice(0, MAX_VOTE);
  if (chosen.length < 2) throw new GameError("There is nothing to choose from yet.");
  const poll: Question = {
    ...q, id: `${q.id}-vote`, type: "poll", clip: undefined, note: undefined,
    options: chosen.map((w, i) => ({ id: `${q.id}-${i}`, text: w.text })),
  };
  const next = game.index + 1;
  return show({ ...game, quiz: { ...game.quiz, questions: game.quiz.questions.toSpliced(next, 0, poll) } }, next, now);
}

/** Who share first place at the last answer, and could still settle it. Nobody where that means nothing. */
export function tied(game: Game): string[] {
  if (game.phase !== "reveal" || game.index < game.quiz.questions.length - 1 || game.teams || game.together || game.solo) return [];
  const first = ranking(game).filter((r) => r.rank === 1 && r.player.score > 0);
  return first.length > 1 ? first.map((r) => r.player.name) : [];
}

/** Who the question on the screen is for. */
export const askedNow = (game: Game): Player[] => {
  const among = currentQuestion(game)?.among;
  return Object.values(game.players).filter((p) => !among || among.includes(p.name));
};

const TIE_SECONDS = 20;

/** One more question for who share first place: how many bubbles are there? The closest wins by a shell. `prompt` is in the words of the host. */
export function breakTie(game: Game, prompt: string, now: number): Game {
  const among = tied(game);
  if (among.length === 0) return game;
  const next = game.index + 1;
  const { image, count } = bubbles(`${game.pin}:${next}`);
  const q: Question = {
    id: `tie-${next}`, type: "estimate", prompt: prompt.trim().slice(0, 240), image, target: count, among,
    seconds: TIE_SECONDS, double: false, options: [], correct: [], accepted: [],
  };
  return show({ ...game, quiz: { ...game.quiz, questions: [...game.quiz.questions, q] } }, next, now);
}

/** Streaks and right answers stay as they were: not everyone could win this one. */
function closeTie(game: Game, q: Question, now: number): Game {
  const ranks = new Map(ranking(game).map((r) => [r.player.id, r.rank]));
  const given = Object.entries(game.answers[q.id] ?? {});
  const off = (a: Answer) => distance(Number(a.text), q.target!);
  const best = Math.min(...given.map(([, a]) => off(a)));
  const scored = Object.fromEntries(given.map(([id, a]) => [id, { ...a, correct: off(a) === best, points: off(a) === best ? 1 : 0 }]));
  const players = Object.fromEntries(Object.entries(game.players).map(([id, p]) => [id, { ...p, previousRank: ranks.get(id)!, score: p.score + (scored[id]?.points ?? 0) }]));
  return enter({ ...game, players, ...closing(game, now), answers: { ...game.answers, [q.id]: scored } }, "reveal", now);
}

/* ---------- reading ---------- */

export function ranking(game: Game): { player: Player; rank: number }[] {
  const sorted = Object.values(game.players).sort(
    (a, b) => b.score - a.score || a.joinedAt - b.joinedAt,
  );
  let rank = 0;
  return sorted.map((player, i) => {
    if (i === 0 || player.score !== sorted[i - 1]!.score) rank = i + 1;
    return { player, rank };
  });
}

export function correctLabels(q: Question): string[] {
  if (!isScored(q)) return [];
  if (q.type === "order") return q.options.map((o) => optionName(q, o));
  if (q.type === "text") return q.accepted.slice(0, 1);
  if (q.type === "estimate") return [amount(q.target ?? 0, q.unit)];
  return q.options.filter((o) => q.correct.includes(o.id)).map((o) => optionName(q, o));
}

/** 12500, "km" -> "12 500 km". Spaces read the same in every language. */
export function amount(value: number, unit?: string): string {
  const [whole, decimals] = String(value).split(".") as [string, string?];
  const spaced = /^-?\d{5,}$/.test(whole)
    ? whole.replace(/\B(?=(\d{3})+$)/g, "\u202f")
    : whole;
  return `${spaced}${decimals ? `.${decimals}` : ""}${unit ? ` ${unit}` : ""}`;
}

const rightPictures = (q: Question) => q.options.flatMap((o) => (o.image && q.correct.includes(o.id) ? [o.image] : []));
const rightPlace = (q: Question) => (q.type === "pin" && q.image && q.spot ? { image: q.image, spot: q.spot } : undefined);

/** What is the same for every phone. A server reads this once for all of them. */
export function stageOf(game: Game): Stage {
  const q = currentQuestion(game);
  const ranked = ranking(game);
  const revealed = game.phase === "reveal" || game.phase === "standings";
  return {
    apart: game.apart,
    pin: game.pin,
    title: game.quiz.title,
    phase: game.phase,
    index: game.index,
    total: game.quiz.questions.length,
    number: numbering(game.quiz.questions, game.index),
    phaseStartedAt: game.phaseStartedAt,
    phaseEndsAt: game.phaseEndsAt,
    playerCount: ranked.length,
    question: q && {
      id: q.id,
      type: q.type,
      prompt: q.prompt,
      seconds: secondsFor(game, q),
      double: q.double,
      multiple: isMultiple(q),
      unit: q.unit,
      image: q.type === "pin" && game.phase === "question" ? q.image : undefined,
      ...(game.apart && game.phase === (q.type === "slide" ? "reveal" : "question") && {
        image: q.image,
        slow: q.slow,
        clip: q.clip,
        note: q.type === "slide" ? q.note : undefined,
      }),
      minutes: q.minutes,
      among: q.among,
      options: game.phase === "ready" ? [] : shownOptions(q, game.pin),
    },
    solution:
      q && revealed && q.type !== "slide"
        ? {
            scored: isScored(q),
            off: q.off,
            answers: correctLabels(q),
            note: q.note,
            picture: game.apart && q.type !== "pin" ? q.image : undefined,
            place: game.apart && !q.off ? rightPlace(q) : undefined,
            pictures: rightPictures(q),
          }
        : null,
    closedAt: revealed ? game.closedAt?.[game.index] : undefined,
    scores: revealed || game.phase === "finished" ? ranked.map(({ player }) => ({ name: player.name, score: player.score })) : [],
    teams:
      game.phase === "lobby" || game.phase === "standings" || game.phase === "finished"
        ? teamRanking(game)
        : [],
    teamCount: game.teams ?? 0,
    together: game.together && (revealed || game.phase === "finished") ? together(game) : undefined,
    nextPin: game.phase === "finished" || game.phase === "lobby" ? game.nextPin : undefined,
  };
}

/** That, seen from one seat. `mine` is the answer to the question on stage. */
export function seen({ solution, closedAt, scores, ...stage }: Stage, me: Seat, mine: Answer | undefined): PlayerView {
  const above = scores.filter((other) => other.score > me.score);
  const next = above.at(-1);
  return {
    ...stage,
    late: (closedAt !== undefined && me.joinedAt > closedAt) || undefined,
    me: {
      name: me.name,
      look: me.look,
      score: me.score,
      rank: above.length + 1,
      streak: me.streak,
      correctCount: me.correctCount,
      bigHootAvailable: me.bigHootOn === null,
      team: me.team,
    },
    myAnswer: mine
      ? { choices: mine.choices, text: mine.text, bigHoot: mine.bigHoot }
      : null,
    result: solution && (({ scored, ...rest }) => ({
      ...rest,
      correct: scored ? (mine?.correct ?? false) : null,
      points: rest.off ? 0 : (mine?.points ?? 0),
    }))(solution),
    ahead: next && stage.phase !== "finished" && !stage.together ? { name: next.name, gap: next.score - me.score } : null,
  };
}

export function playerView(game: Game, playerId: string): PlayerView | null {
  const me = game.players[playerId];
  const q = currentQuestion(game);
  return me ? seen(stageOf(game), me, q ? game.answers[q.id]?.[playerId] : undefined) : null;
}

/**
 * Adds up a quiz night: this game, and those that ended in the hours before it.
 * The name is what ties a player together, as nobody has an account.
 */
export function evening(
  game: Pick<Game, "phaseStartedAt">,
  all: { phase: Phase; phaseStartedAt: number; players: Pick<Player, "name" | "look" | "score" | "bot">[] }[],
): Evening {
  // A finished game has been in its last phase since it ended.
  const rounds = all
    .filter((g) => g.phase === "finished" && g.phaseStartedAt <= game.phaseStartedAt && game.phaseStartedAt - g.phaseStartedAt < SAME_EVENING_MS)
    // Trying a quiz out with practice otters is no round.
    .filter((g) => g.players.some((p) => !p.bot))
    .sort((a, b) => a.phaseStartedAt - b.phaseStartedAt);
  const totals = new Map<string, Omit<Evening["standings"][number], "rank">>();
  for (const { players } of rounds)
    for (const { name, look, score } of players.filter((p) => !p.bot)) {
      const key = name.toLowerCase();
      const known = totals.get(key);
      totals.set(key, { name, look, score: score + (known?.score ?? 0), rounds: 1 + (known?.rounds ?? 0) });
    }
  const sorted = [...totals.values()].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return { rounds: rounds.length, standings: sorted.map((s) => ({ ...s, rank: 1 + sorted.findIndex((o) => o.score === s.score) })) };
}

/** What someone answered, in words. `say` translates the words that are ours and not the host's. */
export function inWords(q: Question, a: Pick<Answer, "text" | "choices" | "correct">, say = (text: string) => text): string {
  if (q.type === "pin") return say(a.correct ? "On the spot" : "Next to it");
  if (isTyped(q)) return a.text;
  // The order they tapped matters only here.
  if (q.type === "order") return a.choices.map((id) => q.options.filter((o) => o.id === id).map((o) => optionName(q, o))).join(" > ");
  return q.options.filter((o) => a.choices.includes(o.id)).map((o) => (q.type === "boolean" ? say(o.text) : optionName(q, o))).join(" / ");
}

/**
 * Everything one player answered, once the game is over. Leaves out questions
 * that were closed before this player came in, and those the game never reached.
 */
export function review(game: Game, playerId: string): ReviewLine[] {
  const me = game.players[playerId];
  if (!me || game.phase !== "finished") return [];
  return game.quiz.questions.flatMap((q, i) => {
    const closed = game.closedAt?.[i];
    if (!isScored(q) || q.among || closed === undefined || closed < me.joinedAt) return [];
    const a = game.answers[q.id]?.[playerId];
    return [{
      type: q.type, prompt: q.prompt, given: a ? inWords(q, a) : null, answers: correctLabels(q), correct: a?.correct === true,
      pictures: rightPictures(q), place: rightPlace(q), tapped: q.type === "pin" ? a?.text : undefined,
    }];
  });
}

/* ---------- the host's phone ---------- */

/** The phone the host used last this evening, whatever was opened without one in between. */
export const inheritedRemote = (games: (When & Pick<Game, "remote">)[], now: number): string | undefined =>
  games
    .filter((g) => g.remote && isTonight(g, now))
    .sort((a, b) => b.createdAt - a.createdAt)[0]?.remote;

const CODE_MS = 10 * 60 * 1000;

/**
 * The code works once, for ten minutes, and not after the game. False when this
 * phone is the remote already: asking again, after a lost reply, changes nothing.
 */
export function claims(game: Pick<Game, "phase" | "remote" | "remoteCode" | "remoteCodeAt">, code: string, key: string, now: number): boolean {
  if (game.remote === key) return false;
  const open = game.phase !== "finished" && now - (game.remoteCodeAt ?? 0) < CODE_MS;
  if (!open || !game.remoteCode || game.remoteCode !== code || !/^[0-9a-f]{24}$/.test(key))
    throw new GameError("That code does not work any more. Press 📱 on the big screen for a new one.");
  return true;
}

/** Where the host went on with this phone: the round that follows, or else the newest lobby or game made after this one. */
export function remoteNext(
  game: Pick<Game, "pin" | "phase" | "remote" | "nextPin" | "createdAt">,
  others: (When & Pick<Game, "pin" | "remote">)[],
  now: number,
): string | undefined {
  const mine = others.filter((o) => o.pin !== game.pin && o.remote !== undefined && o.remote === game.remote && o.phase !== "finished" && isTonight(o, now));
  const later = mine.filter((o) => o.createdAt > game.createdAt).sort((a, b) => b.createdAt - a.createdAt);
  // In a lobby the host may have started an earlier round instead.
  const running = game.phase === "lobby" ? mine.find((o) => o.phase !== "lobby") : undefined;
  return (mine.find((o) => o.pin === game.nextPin) ?? later[0] ?? running)?.pin;
}

/** Same answer, other spelling: one group, spelled like the first who sent it. Most given first. */
export function grouped(answers: Pick<Answer, "text" | "ms">[]): { key: string; text: string; count: number }[] {
  const groups = new Map<string, { key: string; text: string; count: number }>();
  for (const { text } of answers.toSorted((a, b) => a.ms - b.ms)) {
    const key = normalise(text) || text;
    const known = groups.get(key);
    if (known) known.count++;
    else groups.set(key, { key, text, count: 1 });
  }
  return [...groups.values()].sort((a, b) => b.count - a.count);
}

const FEW = 2;

/** Who had it right first, once the answer is known. Nobody where speed is no virtue, or without anyone to beat. */
export function fastest(game: Game): { name: string; ms: number } | null {
  const q = currentQuestion(game);
  if (game.phase !== "reveal" || !q || q.off || q.type === "estimate" || game.calm || game.together) return null;
  const given = Object.entries(game.answers[q.id] ?? {});
  const [first, second] = given.filter(([, a]) => a.correct).sort(([, a], [, b]) => a.ms - b.ms);
  if (!first || given.length < 2 || first[1].ms === second?.[1].ms) return null;
  return { name: game.players[first[0]]!.name, ms: first[1].ms };
}

/** The last one or two the room is waiting for. Empty as long as that is most of the room. */
export function stragglers(game: Game): string[] {
  const q = currentQuestion(game);
  if (game.phase !== "question" || !q || q.type === "slide") return [];
  const given = game.answers[q.id] ?? {};
  const left = askedNow(game).filter((p) => !given[p.id]).map((p) => p.name);
  return left.length <= FEW && Object.keys(given).length > left.length ? left : [];
}

/** Needs only the answers to the current question. */
export function remoteView(game: Game): RemoteView {
  const q = currentQuestion(game);
  const { pin, phase, index, phaseEndsAt, quiz } = game;
  return {
    pin,
    title: quiz.title,
    phase,
    index,
    total: quiz.questions.length,
    number: numbering(quiz.questions, index),
    phaseEndsAt,
    breakEndsAt: (phase === "reveal" && breakEnds(q, game.phaseStartedAt)) || undefined,
    players: askedNow(game).length,
    answered: q ? Object.keys(game.answers[q.id] ?? {}).length : 0,
    question: q && { id: q.id, type: q.type, prompt: q.prompt, answers: correctLabels(q), note: q.note, cue: q.cue, off: q.off, scored: isScored({ type: q.type }) && !q.among, place: rightPlace(q) },
    auto: game.auto,
    tied: tied(game),
    waitingFor: stragglers(game),
    others: phase === "reveal" && q?.type === "text" && !q.off ? grouped(Object.values(game.answers[q.id] ?? {}).filter((a) => !a.correct)).slice(0, 8) : [],
    accepted: phase === "reveal" && q && !q.off ? grouped(Object.values(game.answers[q.id] ?? {}).filter((a) => a.before)) : [],
    words: phase === "reveal" && q?.type === "cloud" ? grouped(Object.values(game.answers[q.id] ?? {})).slice(0, 12) : [],
    // Which ones a short game gets is not settled before it starts.
    upNext: phase === "finished" || (phase === "lobby" && game.length) ? undefined : quiz.questions[index + 1]?.prompt,
  };
}

export type QuestionReport = {
  question: Question;
  /** Players who were in the game when it closed. */
  present: number;
  answered: number;
  correct: number;
  averageMs: number | null;
};

export function report(game: Game): QuestionReport[] {
  const players = Object.values(game.players);
  return game.quiz.questions
    .map((question, i) => ({ question, closed: game.closedAt?.[i], i }))
    // Nobody may have answered a question that was asked.
    .filter(({ question, closed, i }) => question.type !== "slide" && (closed !== undefined || i < game.index || game.answers[question.id]))
    .map(({ question, closed }) => {
      const all = Object.values(game.answers[question.id] ?? {});
      return {
        question,
        present: question.among ? question.among.length : closed === undefined ? players.length : players.filter((p) => p.joinedAt <= closed).length,
        answered: all.length,
        correct: all.filter((a) => a.correct).length,
        averageMs: all.length
          ? all.reduce((sum, a) => sum + a.ms, 0) / all.length
          : null,
      };
    });
}

/** Questions most of the room got wrong. An estimate is always lost by most, so it says nothing. */
export function hardQuestions(game: Game): Question[] {
  return report(game)
    .filter(({ question, correct, present }) => isScored(question) && question.type !== "estimate" && correct * 2 < present)
    .map((r) => r.question);
}

export function awards(
  game: Game,
): { title: string; player: Player; detail: string }[] {
  const players = Object.values(game.players);
  const list: { title: string; player: Player; detail: string }[] = [];
  const streak = players
    .filter((p) => p.bestStreak >= 2)
    .sort((a, b) => b.bestStreak - a.bestStreak)[0];
  if (streak)
    list.push({
      title: "On a roll",
      player: streak,
      detail: `${streak.bestStreak} right in a row`,
    });
  const pace = (p: Player) => p.correctMs / p.correctCount;
  const quick = players
    .filter((p) => !game.calm && p.correctCount >= 2)
    .sort((a, b) => pace(a) - pace(b))[0];
  if (quick)
    list.push({
      title: "Quickest paws",
      player: quick,
      detail: `${(pace(quick) / 1000).toFixed(1)} s per right answer`,
    });
  const brave = players
    .map((p) => ({
      p,
      points: p.bigHootOn ? (game.answers[p.bigHootOn]?.[p.id]?.points ?? 0) : 0,
    }))
    .filter((x) => x.points > 0)
    .sort((a, b) => b.points - a.points)[0];
  if (brave)
    list.push({
      title: "Biggest splash",
      player: brave.p,
      detail: `${brave.points} shells from one Big Splash`,
    });
  const climber = comeback(game);
  if (climber) list.push({ title: "Biggest comeback", player: climber.player, detail: `from place ${climber.from} to place ${climber.to}` });
  const guesser = closestGuess(game);
  if (guesser) list.push({ title: "Closest guess", player: guesser.player, detail: `${amount(guesser.guess)}, and it was ${amount(guesser.target)}` });
  return list;
}

/** Less than this happens to everyone. */
const CLIMB = 3;

/** Who rose most from their lowest place, counting from the third question. Not where places mean nothing. */
function comeback(game: Game): { player: Player; from: number; to: number } | null {
  if (game.together || game.teams) return null;
  const final = ranking(game);
  const scores = new Map(final.map(({ player }) => [player.id, 0]));
  const lowest = new Map<string, number>();
  game.quiz.questions.filter((q) => isScored(q) && game.answers[q.id]).forEach((q, n) => {
    for (const [id, score] of scores) scores.set(id, Math.max(0, score + (game.answers[q.id]![id]?.points ?? 0)));
    if (n < 2) return;
    for (const [id, score] of scores) lowest.set(id, Math.max(lowest.get(id) ?? 0, 1 + [...scores.values()].filter((other) => other > score).length));
  });
  const [best] = final.map(({ player, rank }) => ({ player, from: lowest.get(player.id) ?? 0, to: rank })).sort((a, b) => b.from - b.to - (a.from - a.to));
  return best && best.from - best.to >= CLIMB ? best : null;
}

/** Of all estimates the one that came nearest, for its size. */
function closestGuess(game: Game): { player: Player; guess: number; target: number } | null {
  const [best] = game.quiz.questions
    .filter((q) => q.type === "estimate" && isScored(q) && !q.among)
    .flatMap((q) => Object.entries(game.answers[q.id] ?? {}).flatMap(([id, a]) => {
      const player = game.players[id];
      const guess = Number(a.text);
      const target = q.target ?? 0;
      return player ? [{ player, guess, target, off: distance(guess, target) / Math.max(1, Math.abs(target)) }] : [];
    }))
    .sort((a, b) => a.off - b.off);
  return best && best.off <= 0.1 ? best : null;
}

export function summary(game: Game): GameSummary {
  const over = game.phase === "finished";
  const ranked = ranking(game);
  return {
    pin: game.pin,
    title: game.quiz.title,
    emoji: game.quiz.emoji,
    phase: game.phase,
    createdAt: game.createdAt,
    players: ranked.length,
    winners: over && !game.teams && !game.together ? ranked.filter((r) => r.rank === 1 && r.player.score > 0).map((r) => r.player.name) : [],
    together: game.together,
    winningTeams: over ? teamRanking(game).filter((t) => t.rank === 1 && t.score > 0).map((t) => t.team) : [],
  };
}

/* ---------- validation ---------- */

export function quizProblems(
  quiz: Quiz,
): { questionId: string | null; message: string }[] {
  const out: { questionId: string | null; message: string }[] = [];
  if (!quiz.title.trim())
    out.push({ questionId: null, message: "Give the quiz a title." });
  if (quiz.questions.every((q) => q.type === "slide"))
    out.push({ questionId: null, message: "Add at least one question." });
  quiz.questions.forEach((q, i) => {
    const add = (message: string) =>
      out.push({ questionId: q.id, message: `Question ${i + 1}: ${message}` });
    if (!q.prompt.trim()) add(q.type === "slide" ? "give the slide a title." : "write the question.");
    if (q.type === "text") {
      if (!q.accepted.some((a) => a.trim())) add("add an accepted answer.");
      return;
    }
    if (q.type === "estimate") {
      if (q.target === undefined || !Number.isFinite(q.target)) add("fill in the true value.");
      return;
    }
    if (q.type === "pin") {
      if (!q.image) add("add a picture.");
      else if (!q.spot) add("tap the right spot on the picture.");
      return;
    }
    if (q.type === "cloud" || q.type === "slide") return;
    if (q.options.length < 2) add("needs at least two options.");
    // Its place would give away the order, so there a picture needs a text.
    if (q.options.some((o) => !(q.type === "order" ? o.text.trim() : optionName(q, o)))) add("fill in every option, or remove the empty ones.");
    if (q.type === "order") {
      if (q.options.length === 2) add("needs at least three things to put in order.");
      const things = q.options.map((o) => normalise(o.text) || o.text.trim()).filter(Boolean);
      if (new Set(things).size < things.length) add("has two things that are the same.");
      return;
    }
    if (q.type !== "poll" && q.correct.length === 0) add("mark a right answer.");
  });
  return out;
}
