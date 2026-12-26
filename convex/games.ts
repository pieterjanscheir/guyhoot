/**
 * Thin wrappers around src/lib/engine.ts: load what a rule needs, run the rule,
 * store what changed. All rules live in the engine.
 */
import { ConvexError, v } from "convex/values";
import { accepted, accepts, tally } from "../src/lib/cheers";
import * as engine from "../src/lib/engine";
import type { Answer, Game, Player, Phase } from "../src/lib/types";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { findQuiz, toQuiz } from "./quizzes";
import { look } from "./schema";

const DAY = 24 * 60 * 60 * 1000;
/** How many of a host's games to look at for players to bring along. More than anyone plays in an evening. */
const NEARBY_GAMES = 20;

/* ---------- loading ---------- */

const findGame = (ctx: QueryCtx, pin: string) =>
  ctx.db.query("games").withIndex("by_pin", (q) => q.eq("pin", pin)).unique();

const findPlayer = (ctx: QueryCtx, game: Id<"games">, id: string) =>
  ctx.db.query("players").withIndex("by_game", (q) => q.eq("game", game).eq("id", id)).unique();

const findAnswer = (ctx: QueryCtx, game: Id<"games">, question: string, player: string) =>
  ctx.db
    .query("answers")
    .withIndex("by_question", (q) => q.eq("game", game).eq("question", question).eq("player", player))
    .unique();

const loadPlayers = (ctx: QueryCtx, game: Id<"games">) =>
  ctx.db.query("players").withIndex("by_game", (q) => q.eq("game", game)).collect();

const answersOf = (ctx: QueryCtx, game: Id<"games">, question?: string) =>
  ctx.db
    .query("answers")
    .withIndex("by_question", (q) => (question === undefined ? q.eq("game", game) : q.eq("game", game).eq("question", question)))
    .collect();

/** Answers to the current question, or to all of them once the game is over. */
const loadAnswers = (ctx: QueryCtx, game: Doc<"games">) => {
  return answersOf(ctx, game._id, game.phase === "finished" ? undefined : (game.quiz.questions[game.index]?.id ?? ""));
};

const findCheer = (ctx: QueryCtx, game: Id<"games">, player: string) =>
  ctx.db.query("cheers").withIndex("by_game", (q) => q.eq("game", game).eq("player", player)).unique();

const findOpinion = (ctx: QueryCtx, game: Id<"games">, player: string) =>
  ctx.db.query("opinions").withIndex("by_game", (q) => q.eq("game", game).eq("player", player)).unique();

const loadOpinions = (ctx: QueryCtx, game: Id<"games">) =>
  ctx.db.query("opinions").withIndex("by_game", (q) => q.eq("game", game)).collect();

const loadCheers = (ctx: QueryCtx, game: Id<"games">) =>
  ctx.db.query("cheers").withIndex("by_game", (q) => q.eq("game", game)).collect();

function byQuestion(rows: Doc<"answers">[]): Game["answers"] {
  const out: Game["answers"] = {};
  for (const { _id: _row, _creationTime: _made, game: _game, question, player, ...answer } of rows)
    (out[question] ??= {})[player] = answer satisfies Answer;
  return out;
}

function toGame(doc: Doc<"games">, players: Doc<"players">[], answers: Doc<"answers">[]): Game {
  const { _id, _creationTime, owner, ...game } = doc;
  return {
    ...game,
    players: Object.fromEntries(
      players.map(({ _id: _row, _creationTime: _made, game: _game, ...p }) => [p.id, p satisfies Player]),
    ),
    answers: byQuestion(answers),
  };
}

/* ---------- changing ---------- */

/** Rule violations reach the player as text; anything else stays a server error. */
function rule<T>(run: () => T): T {
  try {
    return run();
  } catch (e) {
    if (e instanceof engine.GameError) throw new ConvexError(e.message);
    throw e;
  }
}

async function change(ctx: MutationCtx, doc: Doc<"games">, step: (game: Game) => Game) {
  const players = await loadPlayers(ctx, doc._id);
  const answers = await loadAnswers(ctx, doc);
  const before = toGame(doc, players, answers);
  const after = rule(() => step(before));
  if (after === before) return;

  const { phase, index, phaseStartedAt, phaseEndsAt, locked, teams, together, length, calm, roomy, dice, apart, auto, closedAt, closestAt, quiz } = after;
  let { nextPin } = after;
  if (phase === "finished" && doc.phase !== "finished") {
    const later = await ctx.db
      .query("games")
      .withIndex("by_owner", (q) => q.eq("owner", doc.owner).gt("createdAt", doc.createdAt))
      .take(NEARBY_GAMES);
    nextPin = engine.preparedNext(doc, later, Date.now());
  }
  await ctx.db.patch(doc._id, { phase, index, phaseStartedAt, phaseEndsAt, locked, teams, together, length, calm, roomy, dice, apart, auto, nextPin, closedAt, closestAt, ...(quiz !== before.quiz && { quiz }) });
  for (const row of players) {
    const next = after.players[row.id];
    if (next && next !== before.players[row.id]) await ctx.db.patch(row._id, next);
  }
  for (const row of answers) {
    const next = after.answers[row.question]?.[row.player];
    if (next && next !== before.answers[row.question]?.[row.player]) await ctx.db.patch(row._id, next);
  }
  if (phaseEndsAt !== null && phaseEndsAt !== doc.phaseEndsAt) await planTick(ctx, doc, phase, phaseEndsAt);
}

const planTick = (ctx: MutationCtx, doc: Doc<"games">, phase: Phase, endsAt: number) =>
  ctx.scheduler.runAt(endsAt + (phase === "question" ? engine.GRACE_MS : 0), internal.games.tick, { game: doc._id, endsAt });

async function need(ctx: QueryCtx, pin: string) {
  const game = await findGame(ctx, pin);
  if (!game) throw new ConvexError("No game with that PIN.");
  return game;
}

async function needHosted(ctx: QueryCtx, pin: string, owner: string) {
  const game = await need(ctx, pin);
  if (game.owner !== owner) throw new ConvexError("Only the host can do that.");
  return game;
}

/** The host, or the phone the host uses as a remote control. */
async function needDriven(ctx: QueryCtx, pin: string, key: string) {
  const game = await need(ctx, pin);
  if (game.owner !== key && game.remote !== key) throw new ConvexError("Only the host can do that.");
  return game;
}

/** The id of the host's own game, without reading the game. Those from before `hosts` have no row there. */
async function hostedId(ctx: QueryCtx, pin: string, owner: string): Promise<Id<"games"> | null> {
  const row = await ctx.db.query("hosts").withIndex("by_pin", (q) => q.eq("pin", pin)).unique();
  if (row) return row.owner === owner ? row.game : null;
  const game = await findGame(ctx, pin);
  return game?.owner === owner ? game._id : null;
}

/** The host's games of a while, newest first. */
const latestGames = (ctx: QueryCtx, owner: string, since = 0, until = Infinity) =>
  ctx.db.query("games").withIndex("by_owner", (q) => q.eq("owner", owner).gt("createdAt", since).lte("createdAt", until)).order("desc").take(NEARBY_GAMES);

/** A lobby may be made the day before it is played. What was tonight, the rules decide. */
const MADE_BEFORE_MS = 2 * 24 * 60 * 60 * 1000;
const tonight = (ctx: QueryCtx, owner: string) => latestGames(ctx, owner, Date.now() - MADE_BEFORE_MS);

/** Points everyone who is waiting elsewhere with this host to this game. */
async function bringAlong(ctx: MutationCtx, owner: string, pin: string) {
  const latest = await ctx.db
    .query("games")
    .withIndex("by_owner", (q) => q.eq("owner", owner))
    .order("desc")
    .take(NEARBY_GAMES);
  for (const game of engine.leftBehind(latest, Date.now())) {
    if (game.pin === pin) continue;
    const anyone = await ctx.db.query("players").withIndex("by_game", (q) => q.eq("game", game._id)).first();
    if (anyone) await ctx.db.patch(game._id, { nextPin: pin });
  }
}

/* ---------- host ---------- */

/** The big screen, without the answers: those have a query of their own, or each would load the quiz and all players again. */
export const hosted = query({
  args: { owner: v.string(), pin: v.string() },
  handler: async (ctx, { owner, pin }) => {
    const game = await findGame(ctx, pin);
    return game?.owner === owner ? toGame(game, await loadPlayers(ctx, game._id), []) : null;
  },
});

/** The answers to one question, or to all of them. Player ids are secret, so only for the host. */
export const given = query({
  args: { owner: v.string(), pin: v.string(), question: v.optional(v.string()) },
  handler: async (ctx, { owner, pin, question }) => {
    const game = await hostedId(ctx, pin, owner);
    return game && byQuestion(await answersOf(ctx, game, question));
  },
});

/** Both in one, for pages from before those two. */
export const host = query({
  args: { owner: v.string(), pin: v.string() },
  handler: async (ctx, { owner, pin }) => {
    const game = await findGame(ctx, pin);
    if (!game || game.owner !== owner) return null;
    return toGame(game, await loadPlayers(ctx, game._id), await loadAnswers(ctx, game));
  },
});

/** The host's latest games that anyone joined, newest first. */
export const recent = query({
  args: { owner: v.string() },
  handler: async (ctx, { owner }) => {
    const found = [];
    let seen = 0;
    // One by one, so it reads no further than needed. Lobbies nobody joined do not count.
    for await (const game of ctx.db.query("games").withIndex("by_owner", (q) => q.eq("owner", owner)).order("desc")) {
      const players = await loadPlayers(ctx, game._id);
      if (players.length) found.push(engine.summary(toGame(game, players, [])));
      if (found.length === engine.RECENT_GAMES || ++seen === 3 * NEARBY_GAMES) break;
    }
    return found;
  },
});

/** A quiz night of several games, added up to this one. */
export const evening = query({
  args: { owner: v.string(), pin: v.string() },
  handler: async (ctx, { owner, pin }) => {
    const game = await findGame(ctx, pin);
    if (!game || game.owner !== owner) return null;
    // Rounds may be made in the afternoon, and played in another order.
    const before = await latestGames(ctx, owner, game.phaseStartedAt - MADE_BEFORE_MS, game.phaseStartedAt);
    const finished = before.filter((g) => g.phase === "finished" && game.phaseStartedAt - g.phaseStartedAt < engine.SAME_EVENING_MS);
    return engine.evening(game, await Promise.all(finished.map(async (g) => ({ ...g, players: await loadPlayers(ctx, g._id) }))));
  },
});

/** Opens the lobby of a new game. */
async function open(ctx: MutationCtx, owner: string, quizId: string, before?: Game) {
  const found = await findQuiz(ctx, owner, quizId);
  if (!found) throw new ConvexError("That quiz no longer exists.");
  const quiz = toQuiz(found);
  let pin: string;
  do pin = String(100000 + Math.floor(Math.random() * 900000));
  while (await findGame(ctx, pin));
  const { players, answers, ...game } = rule(() => {
    const lobby = engine.createGame(quiz, pin, Date.now());
    return before ? engine.likeBefore(lobby, before, Math.random) : lobby;
  });
  await bringAlong(ctx, owner, pin);
  const id = await ctx.db.insert("games", { owner, ...game, remote: before?.remote ?? engine.inheritedRemote(await tonight(ctx, owner), Date.now()) });
  await ctx.db.insert("hosts", { pin, owner, game: id });
  return pin;
}

export const create = mutation({
  args: { owner: v.string(), quizId: v.string() },
  handler: (ctx, { owner, quizId }) => open(ctx, owner, quizId),
});

/** The same quiz once more, by the same rules. Asked for twice, it is still one game. */
export const again = mutation({
  args: { owner: v.string(), pin: v.string() },
  handler: async (ctx, { owner, pin }) => {
    const game = await needDriven(ctx, pin, owner);
    if (game.phase !== "finished") return null;
    if (game.again && engine.canJoin(await findGame(ctx, game.again))) return game.again;
    const next = await open(ctx, game.owner, game.quiz.id, toGame(game, [], []));
    await ctx.db.patch(game._id, { again: next });
    return next;
  },
});

export const advance = mutation({
  args: {
    owner: v.string(),
    pin: v.string(),
    from: v.object({ phase: v.string(), index: v.number() }),
  },
  handler: async (ctx, { owner, pin, from }) => {
    const game = await needDriven(ctx, pin, owner);
    // A double click, or a click that raced the timer, must not skip a phase.
    if (game.phase !== from.phase || game.index !== from.index) return;
    const now = Date.now();
    // Only now, as this round may have been prepared before the others were played.
    const asked = game.phase === "lobby" && game.length ? engine.playedBefore(game.quiz.id, await tonight(ctx, game.owner), now) : [];
    await change(ctx, game, (g) => engine.advance(g, now, asked));
    if (from.phase === "lobby") await bringAlong(ctx, game.owner, pin);
  },
});

export const end = mutation({
  /** `next` is the lobby its players should go to. */
  args: { owner: v.string(), pin: v.string(), next: v.optional(v.string()) },
  handler: async (ctx, { owner, pin, next }) => {
    const game = await needDriven(ctx, pin, owner);
    await change(ctx, game, (g) => engine.endGame(g, Date.now()));
    const lobby = next && (await findGame(ctx, next));
    if (lobby && lobby.owner === game.owner && engine.canJoin(lobby)) await ctx.db.patch(game._id, { nextPin: next });
  },
});

export const setLocked = mutation({
  args: { owner: v.string(), pin: v.string(), locked: v.boolean() },
  handler: async (ctx, { owner, pin, locked }) =>
    ctx.db.patch((await needHosted(ctx, pin, owner))._id, { locked }),
});

export const setTeams = mutation({
  args: { owner: v.string(), pin: v.string(), teams: v.number() },
  handler: async (ctx, { owner, pin, teams }) =>
    change(ctx, await needHosted(ctx, pin, owner), (g) => engine.setTeams(g, teams)),
});

export const setLength = mutation({
  args: { owner: v.string(), pin: v.string(), length: v.number() },
  handler: async (ctx, { owner, pin, length }) =>
    change(ctx, await needHosted(ctx, pin, owner), (g) => engine.setLength(g, length)),
});

export const setDice = mutation({
  args: { owner: v.string(), pin: v.string(), dice: v.boolean() },
  handler: async (ctx, { owner, pin, dice }) =>
    change(ctx, await needHosted(ctx, pin, owner), (g) => engine.setDice(g, dice)),
});

export const setRoomy = mutation({
  args: { owner: v.string(), pin: v.string(), roomy: v.boolean() },
  handler: async (ctx, { owner, pin, roomy }) =>
    change(ctx, await needHosted(ctx, pin, owner), (g) => engine.setRoomy(g, roomy)),
});

export const setCalm = mutation({
  args: { owner: v.string(), pin: v.string(), calm: v.boolean() },
  handler: async (ctx, { owner, pin, calm }) =>
    change(ctx, await needHosted(ctx, pin, owner), (g) => engine.setCalm(g, calm)),
});

/** Writes the quiz snapshot itself, which `change` never does. */
export const shuffle = mutation({
  args: { owner: v.string(), pin: v.string() },
  handler: async (ctx, { owner, pin }) => {
    const doc = await needHosted(ctx, pin, owner);
    const { quiz, shuffled, unshuffled } = rule(() => engine.shuffle(toGame(doc, [], []), Math.random));
    await ctx.db.patch(doc._id, { quiz, shuffled, unshuffled });
  },
});

export const extend = mutation({
  args: { owner: v.string(), pin: v.string(), index: v.number() },
  handler: async (ctx, { owner, pin, index }) => {
    // Reads no players or answers, so it does not get in the way of a roomful answering.
    const doc = await needDriven(ctx, pin, owner);
    const before = toGame(doc, [], []);
    const { phase, phaseEndsAt, quiz } = engine.extend(before, index, Date.now());
    if (quiz !== before.quiz) await ctx.db.patch(doc._id, { quiz });
    if (phaseEndsAt === null || phaseEndsAt === doc.phaseEndsAt) return;
    await ctx.db.patch(doc._id, { phaseEndsAt });
    await planTick(ctx, doc, phase, phaseEndsAt);
  },
});

export const setApart = mutation({
  args: { owner: v.string(), pin: v.string(), apart: v.boolean() },
  handler: async (ctx, { owner, pin, apart }) =>
    change(ctx, await needHosted(ctx, pin, owner), (g) => engine.setApart(g, apart)),
});

export const setAuto = mutation({
  args: { owner: v.string(), pin: v.string(), auto: v.boolean() },
  handler: async (ctx, { owner, pin, auto }) =>
    change(ctx, await needDriven(ctx, pin, owner), (g) => engine.setAuto(g, auto, Date.now())),
});

export const accept = mutation({
  args: { owner: v.string(), pin: v.string(), questionId: v.string(), text: v.string(), undo: v.optional(v.boolean()) },
  handler: async (ctx, { owner, pin, questionId, text, undo }) =>
    change(ctx, await needDriven(ctx, pin, owner), (g) => (undo ? engine.unaccept : engine.accept)(g, questionId, text)),
});

/** Takes the question on the screen out, or back in. */
export const setCounts = mutation({
  args: { owner: v.string(), pin: v.string(), questionId: v.string(), counts: v.boolean() },
  handler: async (ctx, { owner, pin, questionId, counts }) =>
    change(ctx, await needDriven(ctx, pin, owner), (g) => engine.setCounts(g, questionId, counts)),
});

export const voteOn = mutation({
  args: { owner: v.string(), pin: v.string(), questionId: v.string(), words: v.array(v.string()) },
  handler: async (ctx, { owner, pin, questionId, words }) =>
    change(ctx, await needDriven(ctx, pin, owner), (g) => engine.voteOn(g, questionId, words, Date.now())),
});

export const breakTie = mutation({
  args: { owner: v.string(), pin: v.string(), prompt: v.string() },
  handler: async (ctx, { owner, pin, prompt }) =>
    change(ctx, await needDriven(ctx, pin, owner), (g) => engine.breakTie(g, prompt, Date.now())),
});

/* ---------- the host's phone ---------- */

export const inviteRemote = mutation({
  args: { owner: v.string(), pin: v.string(), code: v.string() },
  handler: async (ctx, { owner, pin, code }) => {
    const game = await needHosted(ctx, pin, owner);
    if (!/^[0-9a-f]{24}$/.test(code)) throw new ConvexError("Try again.");
    await ctx.db.patch(game._id, { remoteCode: code, remoteCodeAt: Date.now() });
  },
});

/** Closes the invitation. Whoever just used it stays. */
export const withdrawRemote = mutation({
  args: { owner: v.string(), pin: v.string() },
  handler: async (ctx, { owner, pin }) =>
    ctx.db.patch((await needHosted(ctx, pin, owner))._id, { remoteCode: undefined }),
});

/** From every game, also finished ones: a later game takes the phone over from those. */
export const dropRemote = mutation({
  args: { owner: v.string(), pin: v.string() },
  handler: async (ctx, { owner, pin }) => {
    const gone = { remote: undefined, remoteCode: undefined };
    await ctx.db.patch((await needHosted(ctx, pin, owner))._id, gone);
    for (const game of await latestGames(ctx, owner)) await ctx.db.patch(game._id, gone);
  },
});

/** Also for the other rounds of this evening: ready for later, or over, so that no older phone comes back from those. */
export const claimRemote = mutation({
  args: { pin: v.string(), code: v.string(), key: v.string() },
  handler: async (ctx, { pin, code, key }) => {
    const game = await need(ctx, pin);
    if (!rule(() => engine.claims(game, code, key, Date.now()))) return;
    await ctx.db.patch(game._id, { remote: key, remoteCode: undefined });
    for (const other of await tonight(ctx, game.owner))
      if (other._id !== game._id && engine.isTonight(other, Date.now())) await ctx.db.patch(other._id, { remote: key });
  },
});

/** Has the answers, so only for the phone the host let in. */
export const remote = query({
  args: { pin: v.string(), key: v.string() },
  handler: async (ctx, { pin, key }) => {
    const game = await findGame(ctx, pin);
    if (!game || game.remote !== key) return null;
    const answers = game.phase === "question" || game.phase === "reveal" ? await loadAnswers(ctx, game) : [];
    return engine.remoteView(toGame(game, await loadPlayers(ctx, game._id), answers));
  },
});

/** Where the host went on. Apart from `remote`, so it does not read every game again when a player joins. */
export const remoteNext = query({
  args: { pin: v.string(), key: v.string() },
  handler: async (ctx, { pin, key }) => {
    const game = await findGame(ctx, pin);
    if (!game || game.remote !== key || (game.phase !== "lobby" && game.phase !== "finished")) return null;
    return engine.remoteNext(game, await tonight(ctx, game.owner), Date.now()) ?? null;
  },
});

/* ---------- player ---------- */

export const door = query({
  args: { pin: v.string() },
  handler: async (ctx, { pin }) => {
    const game = await findGame(ctx, pin);
    return game && engine.door(game, game.nextPin ? await findGame(ctx, game.nextPin) : null);
  },
});

/** For pages from before `door`. */
export const exists = query({
  args: { pin: v.string() },
  handler: async (ctx, { pin }) => (await findGame(ctx, pin)) !== null,
});

/** What every phone sees, read once for all of them. The one thing that costs more with more players is the list of scores, from the reveal on. */
export const stage = query({
  args: { pin: v.string() },
  handler: async (ctx, { pin }) => {
    const game = await findGame(ctx, pin);
    if (!game) return null;
    const showsScores = game.phase === "reveal" || game.phase === "standings" || game.phase === "finished";
    const { nextPin, ...rest } = engine.stageOf(toGame(game, showsScores ? await loadPlayers(ctx, game._id) : [], []));
    return { ...rest, game: game._id, nextPin: nextPin && engine.canJoin(await findGame(ctx, nextPin)) ? nextPin : undefined };
  },
});

/** What one phone knows besides: its own player and latest answer. Whether that was right is not decided before the question closes. */
export const seat = query({
  args: { game: v.id("games"), playerId: v.string() },
  handler: async (ctx, { game, playerId }) => {
    const player = await findPlayer(ctx, game, playerId);
    if (!player) return null;
    const mine = await ctx.db.query("answers").withIndex("by_player", (q) => q.eq("game", game).eq("player", playerId)).order("desc").first();
    return { me: player, mine };
  },
});

/** Both in one, for pages from before those two. */
export const play = query({
  args: {
    pin: v.string(),
    playerId: v.string(),
    /** This page gets the team sizes from `teamSizes`. Older ones expect them in here. */
    sizesApart: v.optional(v.boolean()),
  },
  handler: async (ctx, { pin, playerId, sizesApart }) => {
    const game = await findGame(ctx, pin);
    if (!game) return null;
    const question = game.quiz.questions[game.index];
    const mine = question && (await findAnswer(ctx, game._id, question.id, playerId));
    // Phones watch this query, so whatever it reads makes all of them reload when it changes.
    // Only screens that show a rank or team sizes need to know about the others.
    const needsEveryone =
      game.phase === "reveal" ||
      game.phase === "standings" ||
      game.phase === "finished" ||
      (game.phase === "lobby" && game.teams !== undefined && !sizesApart);
    const me = needsEveryone ? null : await findPlayer(ctx, game._id, playerId);
    const players = needsEveryone ? await loadPlayers(ctx, game._id) : me ? [me] : [];
    const view = engine.playerView(toGame(game, players, mine ? [mine] : []), playerId);
    if (!view?.nextPin) return view;
    const target = await findGame(ctx, view.nextPin);
    return engine.canJoin(target) ? view : { ...view, nextPin: undefined };
  },
});

/** The same for every phone, so one tap on a team is counted once and not once for each of them. */
export const teamSizes = query({
  args: { pin: v.string() },
  handler: async (ctx, { pin }) => {
    const game = await findGame(ctx, pin);
    return game?.phase === "lobby" ? engine.teamSizes(game.teams ?? 0, await loadPlayers(ctx, game._id)) : [];
  },
});

/** Apart from `play`, so it is only read by those who look back. */
export const review = query({
  args: { pin: v.string(), playerId: v.string() },
  handler: async (ctx, { pin, playerId }) => {
    const game = await findGame(ctx, pin);
    const player = game && (await findPlayer(ctx, game._id, playerId));
    if (!player || game.phase !== "finished") return [];
    const mine = await ctx.db.query("answers").withIndex("by_player", (q) => q.eq("game", game._id).eq("player", playerId)).collect();
    return engine.review(toGame(game, [player], mine), playerId);
  },
});

export const join = mutation({
  args: { pin: v.string(), id: v.string(), name: v.string(), look, bot: v.optional(v.boolean()), team: v.optional(v.number()) },
  handler: async (ctx, { pin, ...input }) => {
    const doc = await need(ctx, pin);
    // Ids become object keys in `host`, and Convex refuses some keys. This is what newId() makes.
    if (!/^[0-9a-f]{24}$/.test(input.id)) throw new ConvexError("Try joining again.");
    const game = toGame(doc, await loadPlayers(ctx, doc._id), []);
    // A retry after a lost reply: this player is already seated.
    if (game.players[input.id]) return;
    const next = rule(() => engine.join(game, input, Date.now()));
    await ctx.db.insert("players", { game: doc._id, ...next.players[input.id]! });
  },
});

export const pickTeam = mutation({
  args: { pin: v.string(), playerId: v.string(), team: v.number() },
  handler: async (ctx, { pin, playerId, team }) => {
    // Like `answer`: touch only this player, so a roomful switching at once does not conflict.
    const doc = await need(ctx, pin);
    const player = await findPlayer(ctx, doc._id, playerId);
    const after = rule(() => engine.pickTeam(toGame(doc, player ? [player] : [], []), playerId, team));
    // Writing the same again would still make every phone look.
    if (player!.team !== team) await ctx.db.patch(player!._id, { team: after.players[playerId]!.team });
  },
});

/** Only the host shows the secret of a seat, for whoever goes on with another phone. */
export const moveSeat = mutation({
  args: { pin: v.string(), from: v.string(), to: v.string() },
  handler: async (ctx, { pin, from, to }) => {
    const game = await need(ctx, pin);
    if (!/^[0-9a-f]{24}$/.test(to)) throw new ConvexError("Try joining again.");
    // A retry after a lost reply.
    if (await findPlayer(ctx, game._id, to)) return;
    const player = await findPlayer(ctx, game._id, from);
    rule(() => engine.moveSeat(toGame(game, player ? [player] : [], []), from, to));
    const answers = await ctx.db.query("answers").withIndex("by_player", (q) => q.eq("game", game._id).eq("player", from)).collect();
    for (const row of answers) await ctx.db.patch(row._id, { player: to });
    const cheer = await findCheer(ctx, game._id, from);
    if (cheer) await ctx.db.delete(cheer._id);
    // Or that seat could say it twice.
    const opinion = await findOpinion(ctx, game._id, from);
    if (opinion) await ctx.db.patch(opinion._id, { player: to });
    await ctx.db.patch(player!._id, { id: to });
  },
});

/** Used by a player leaving and by the host removing someone; both know the secret id. */
export const leave = mutation({
  args: { pin: v.string(), playerId: v.string() },
  handler: async (ctx, { pin, playerId }) => {
    const game = await need(ctx, pin);
    const player = await findPlayer(ctx, game._id, playerId);
    // The result stands: nobody takes the winner off the big screen afterwards.
    if (!player || game.phase === "finished") return;
    const answers = await ctx.db
      .query("answers")
      .withIndex("by_player", (q) => q.eq("game", game._id).eq("player", playerId))
      .collect();
    for (const row of answers) await ctx.db.delete(row._id);
    const cheer = await findCheer(ctx, game._id, playerId);
    if (cheer) await ctx.db.delete(cheer._id);
    await ctx.db.delete(player._id);
    const closestAt = engine.closestWithout(game, (q) => answers.find((a) => a.question === q));
    if (String(closestAt) !== String(game.closestAt)) await ctx.db.patch(game._id, { closestAt });
    await change(ctx, { ...game, closestAt }, (g) => engine.closeIfEveryoneAnswered(g, Date.now()));
  },
});

export const answer = mutation({
  args: {
    pin: v.string(),
    playerId: v.string(),
    questionId: v.string(),
    choices: v.array(v.string()),
    text: v.string(),
    bigHoot: v.boolean(),
  },
  handler: async (ctx, { pin, playerId, ...input }) => {
    // Reads only this player's rows, so a roomful answering at once does not conflict.
    const doc = await need(ctx, pin);
    const player = await findPlayer(ctx, doc._id, playerId);
    const earlier = await findAnswer(ctx, doc._id, input.questionId, playerId);
    const before = toGame(doc, player ? [player] : [], earlier ? [earlier] : []);
    const after = rule(() => engine.submitAnswer(before, playerId, input, Date.now()));
    if (after === before) return;
    await ctx.db.insert("answers", {
      game: doc._id,
      question: input.questionId,
      player: playerId,
      ...after.answers[input.questionId]![playerId]!,
    });
    const { bigHootOn } = after.players[playerId]!;
    if (bigHootOn !== player!.bigHootOn) await ctx.db.patch(player!._id, { bigHootOn });
    await ctx.scheduler.runAfter(0, internal.games.closeIfDone, { game: doc._id, question: input.questionId, among: doc.quiz.questions[doc.index]!.among });
  },
});

/** A reaction for the big screen. Overwrites the previous one, so a game never has more than one per player. */
export const cheer = mutation({
  args: { pin: v.string(), playerId: v.string(), kind: v.number() },
  handler: async (ctx, { pin, playerId, kind }) => {
    const game = await need(ctx, pin);
    if (!(await findPlayer(ctx, game._id, playerId))) return;
    const row = await findCheer(ctx, game._id, playerId);
    const at = Date.now();
    if (!accepts(game.phase, kind, row?.at, at)) return;
    if (row) await ctx.db.patch(row._id, { kind, at });
    else await ctx.db.insert("cheers", { game: game._id, player: playerId, kind, at });
  },
});

/** How somebody liked it. They may change their mind. */
export const opine = mutation({
  args: { pin: v.string(), playerId: v.string(), opinion: v.number() },
  handler: async (ctx, { pin, playerId, opinion }) => {
    const game = await need(ctx, pin);
    if (!accepted(game.phase, opinion) || !(await findPlayer(ctx, game._id, playerId))) return;
    const row = await findOpinion(ctx, game._id, playerId);
    if (row) await ctx.db.patch(row._id, { opinion });
    else await ctx.db.insert("opinions", { game: game._id, player: playerId, opinion });
  },
});

/** Only how many said what: a phone promises not to tell who. */
export const opinions = query({
  args: { owner: v.string(), pin: v.string() },
  handler: async (ctx, { owner, pin }) => {
    const game = await hostedId(ctx, pin, owner);
    return game && tally((await loadOpinions(ctx, game)).map((row) => row.opinion));
  },
});

/** Player ids are secret, so only for the host. */
export const cheers = query({
  args: { owner: v.string(), pin: v.string() },
  handler: async (ctx, { owner, pin }) => {
    const game = await hostedId(ctx, pin, owner);
    return game ? (await loadCheers(ctx, game)).map(({ player, kind, at }) => ({ player, kind, at })) : [];
  },
});

/** Lets a client work out how far its own clock is off. A mutation, because queries are cached. */
export const clock = mutation({ args: {}, handler: async () => Date.now() });

/* ---------- scheduled ---------- */

export const closeIfDone = internalMutation({
  args: { game: v.id("games"), question: v.optional(v.string()), /** Of a tie-breaker: who may answer. */ among: v.optional(v.array(v.string())) },
  handler: async (ctx, { game, question: asked, among }) => {
    let doc: Doc<"games"> | null = null;
    // Planned by a version from before it said which question.
    const question = asked ?? (doc = await ctx.db.get(game))?.quiz.questions[doc?.index ?? 0]?.id;
    if (question === undefined) return;
    // Runs after every answer, so it reads as little as it can: up to the first who still thinks. Mostly
    // that is one of the first few. If not, the question may be over already, and then the rest is no use.
    let done = 0;
    for await (const player of ctx.db.query("players").withIndex("by_game", (q) => q.eq("game", game))) {
      if (among && !among.includes(player.name)) continue;
      if (!(await findAnswer(ctx, game, question, player.id))) return;
      if (++done === 5 && (doc = await ctx.db.get(game))?.phase !== "question") return;
    }
    doc ??= await ctx.db.get(game);
    if (doc?.phase !== "question") return;
    await change(ctx, doc, (g) => engine.closeIfEveryoneAnswered(g, Date.now()));
  },
});

export const tick = internalMutation({
  args: { game: v.id("games"), endsAt: v.number() },
  handler: async (ctx, { game, endsAt }) => {
    const doc = await ctx.db.get(game);
    // The host moved on by hand; that phase has its own tick, if it needs one.
    if (!doc || doc.phaseEndsAt !== endsAt) return;
    // Being called is what counts: a tick that lands a hair early must not stall the game.
    const due = endsAt + (doc.phase === "question" ? engine.GRACE_MS : 0);
    const now = Math.max(Date.now(), due);
    await change(ctx, doc, (g) => engine.tick(g, now));
  },
});

/** Player names and answers are not kept longer than a week. */
export const cleanUp = internalMutation({
  args: {},
  handler: async (ctx) => {
    let old: Doc<"games"> | undefined;
    for await (const game of ctx.db.query("games").withIndex("by_created", (q) => q.lt("createdAt", Date.now() - 7 * DAY))) {
      // A lobby can wait for a week, and be in use now.
      if (Date.now() - game.phaseStartedAt < DAY) continue;
      old = game;
      break;
    }
    if (!old) return;
    // Not more at a time than one transaction may read, whatever is in there: the rest of the games wait behind this one.
    let [rows, size] = [0, 0];
    for await (const row of ctx.db.query("answers").withIndex("by_question", (q) => q.eq("game", old._id))) {
      await ctx.db.delete(row._id);
      size += JSON.stringify(row).length;
      if (++rows === 2000 || size > 3_000_000) break;
    }
    if (rows < 2000 && size <= 3_000_000) {
      for (const row of await loadPlayers(ctx, old._id)) await ctx.db.delete(row._id);
      for (const row of await loadCheers(ctx, old._id)) await ctx.db.delete(row._id);
      for (const row of await loadOpinions(ctx, old._id)) await ctx.db.delete(row._id);
      const row = await ctx.db.query("hosts").withIndex("by_pin", (q) => q.eq("pin", old.pin)).unique();
      if (row) await ctx.db.delete(row._id);
      await ctx.db.delete(old._id);
    }
    await ctx.scheduler.runAfter(0, internal.games.cleanUp, {});
  },
});
